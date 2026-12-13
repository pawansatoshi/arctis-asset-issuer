/**
 * Copyright 2026 Circle Internet Group, Inc.  All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

// Looks a transaction hash up onchain, on behalf of the signed-in wallet, and only then writes the
// row that lets the database record it. The service key stays here, on the server.
//
// A wallet's own transactions (setup on Arc, mints, burns) are checked for sender and target. A
// delivery is matched to the transaction that sent its message: Circle's attestation service gives
// the CCTP nonce of that origin, and the delivery must have logged that nonce. Requests are
// rate limited per client address and per wallet, with counters kept in Postgres.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createPublicClient, getAddress, http, isAddress, type Address, type Hash } from "viem";
import { messageDestinationDomain, messageSourceDomain } from "@/lib/cctp/encoding";
import { createIris } from "@/lib/cctp/iris";
import { ARC_TESTNET, CHAINS, type Chain } from "@/lib/chains";
import {
  clientAddress,
  IP_LIMIT_PER_WINDOW,
  WALLET_LIMIT_PER_WINDOW,
  WINDOW_SECONDS,
  withinLimit,
} from "@/lib/rate-limit";
import {
  checkDelivery,
  checkTransaction,
  isDeliveryKind,
  isTransactionHash,
  isVerifyKind,
  type ObservedTransaction,
  type Verdict,
} from "@/lib/verify";

export const dynamic = "force-dynamic";

const WALLET_IDENTITY_PREFIX = "web3:ethereum:";
// A just-sent transaction can take a moment to reach this server's RPC node.
const LOOKUP_ATTEMPTS = 6;
const LOOKUP_DELAY_MS = 1_500;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POSTGRES_UNIQUE_VIOLATION = "23505";

type Failure = Response;

function json(body: Record<string, unknown>, status: number, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function tooMany() {
  return json({ error: "Too many requests. Wait a minute and try again." }, 429, {
    "Retry-After": String(WINDOW_SECONDS),
  });
}

function serverClient() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret || !url.startsWith("http")) return null;
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function chainClient(chain: Chain) {
  return createPublicClient({ chain: chain.network, transport: http(chain.network.rpcUrls.default.http[0]) });
}

// Reads the transaction and its receipt, waiting briefly for a just-sent one to reach the node.
// A delivery has to have landed, so for those the receipt is waited for as well: public RPC nodes
// sit behind load balancers, and one that has not yet seen the block answers "not found" for a
// receipt another node already has.
async function observe(chain: Chain, hash: Hash, needReceipt = false): Promise<ObservedTransaction | null> {
  const client = chainClient(chain);
  let last: ObservedTransaction | null = null;
  for (let attempt = 0; attempt < LOOKUP_ATTEMPTS; attempt += 1) {
    try {
      const transaction = await client.getTransaction({ hash });
      const receipt = await client.getTransactionReceipt({ hash }).catch(() => null);
      last = {
        chainId: transaction.chainId,
        from: transaction.from,
        to: transaction.to,
        input: transaction.input,
        receipt: receipt && {
          status: receipt.status,
          logs: receipt.logs.map((log) => ({ address: log.address, topics: log.topics })),
        },
      };
      if (last.receipt || !needReceipt) return last;
    } catch {
      // Not found yet: try again below.
    }
    await sleep(LOOKUP_DELAY_MS);
  }
  return last;
}

async function nodeServes(chain: Chain) {
  try {
    return (await chainClient(chain).getChainId()) === chain.network.id;
  } catch {
    return false;
  }
}

async function authenticate(supabase: SupabaseClient, request: Request): Promise<Address | Failure> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in first." }, 401);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return json({ error: "Your session is not valid." }, 401);
  const identity = data.user.identities?.find((entry) => entry.id.startsWith(WALLET_IDENTITY_PREFIX));
  const wallet = identity?.id.slice(WALLET_IDENTITY_PREFIX.length);
  if (!wallet || !isAddress(wallet)) return json({ error: "Sign in with a wallet." }, 401);
  return getAddress(wallet);
}

type Recorded = {
  chain: Chain;
  hash: Hash;
  wallet: Address;
  kind: string;
  origin?: { chain: Chain; hash: Hash; nonce: string };
};

async function record(supabase: SupabaseClient, entry: Recorded) {
  const { error } = await supabase.from("verified_transactions").upsert(
    {
      chain: entry.chain.id,
      transaction_hash: entry.hash.toLowerCase(),
      wallet: entry.wallet.toLowerCase(),
      kind: entry.kind,
      origin_chain: entry.origin?.chain.id ?? null,
      origin_transaction_hash: entry.origin?.hash.toLowerCase() ?? null,
      message_nonce: entry.origin?.nonce.toLowerCase() ?? null,
    },
    { onConflict: "chain,transaction_hash", ignoreDuplicates: true },
  );
  if (!error) return null;
  // Another hash already carries this message or origin: a replay, or a second delivery.
  if (error.code === POSTGRES_UNIQUE_VIOLATION) {
    return json({ error: "That message or transaction was already delivered and recorded." }, 409);
  }
  return json({ error: "The check passed but could not be saved." }, 500);
}

function refuse(verdict: Verdict) {
  return verdict.ok ? null : json({ error: verdict.reason }, 403);
}

export async function POST(request: Request) {
  const supabase = serverClient();
  if (!supabase) return json({ error: "The server is missing its Supabase settings." }, 500);

  // Anonymous floods are cut before anything else is read.
  if (!(await withinLimit(supabase, `ip:${clientAddress(request.headers)}`, IP_LIMIT_PER_WINDOW))) return tooMany();

  const wallet = await authenticate(supabase, request);
  if (typeof wallet !== "string") return wallet;
  if (!(await withinLimit(supabase, `wallet:${wallet.toLowerCase()}`, WALLET_LIMIT_PER_WINDOW))) return tooMany();

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) return json({ error: "Send a JSON body." }, 400);
  const { chainId, hash, kind, assetId, originChainId, originHash } = body as Record<string, unknown>;
  const chain = CHAINS.find((candidate) => candidate.id === chainId);
  if (!chain) return json({ error: "Unknown chain." }, 400);
  if (!isTransactionHash(hash)) return json({ error: "Not a transaction hash." }, 400);
  if (!isVerifyKind(kind)) return json({ error: "Unknown kind." }, 400);
  if (!(await nodeServes(chain))) return json({ error: "The chain's RPC did not answer, or serves another chain." }, 502);

  if (isDeliveryKind(kind)) {
    const originChain = CHAINS.find((candidate) => candidate.id === originChainId);
    if (!originChain || originChain.id === chain.id) return json({ error: "Name the origin chain." }, 400);
    if (!isTransactionHash(originHash)) return json({ error: "Send the origin transaction hash." }, 400);
    // A remote deployment is always sent from Arc.
    if (kind === "setup-delivery" && originChain.id !== ARC_TESTNET.id) {
      return json({ error: "A deployment is sent from Arc." }, 400);
    }

    // The origin must already be verified for this very wallet, as a burn or as a setup step.
    const { data: origin, error: originError } = await supabase
      .from("verified_transactions")
      .select("kind")
      .eq("chain", originChain.id)
      .eq("transaction_hash", originHash.toLowerCase())
      .eq("wallet", wallet.toLowerCase())
      .in("kind", [kind === "delivery" ? "burn" : "setup"])
      .maybeSingle();
    if (originError) return json({ error: "The origin could not be read." }, 502);
    if (!origin) return json({ error: "Verify the originating transaction first." }, 403);

    // Circle's attestation service says which message the origin sent, and so which nonce the
    // delivery has to carry.
    let found;
    try {
      found = await createIris().findMessage({ source: originChain, destination: chain }, originHash);
    } catch {
      return json({ error: "Circle's attestation service did not answer." }, 502);
    }
    if (found.state !== "attested") return json({ error: "Circle has not attested the message yet." }, 409);
    const message = {
      nonce: found.nonce,
      sourceDomain: messageSourceDomain(found.message),
      destinationDomain: messageDestinationDomain(found.message),
    };

    const observed = await observe(chain, hash, true);
    if (!observed) return json({ error: "The transaction was not found on that chain." }, 404);
    const failure = refuse(
      checkDelivery(observed, {
        expectedChainId: chain.network.id,
        wallet,
        originDomain: originChain.cctpDomain,
        deliveryDomain: chain.cctpDomain,
        message,
      }),
    );
    if (failure) return failure;
    const saveFailure = await record(supabase, {
      chain,
      hash,
      wallet,
      kind,
      origin: { chain: originChain, hash: originHash, nonce: message.nonce },
    });
    if (saveFailure) return saveFailure;
    return json({ verified: true, chainId: chain.id, hash, kind, nonce: message.nonce }, 200);
  }

  // The token deploy and the remote deploy are sent on Arc, and so are mints.
  if ((kind === "setup" || kind === "mint") && chain.id !== ARC_TESTNET.id) {
    return json({ error: "That transaction is sent on Arc." }, 400);
  }

  let asset: { issuer: Address; arcToken: Address | null } | undefined;
  if (kind === "mint") {
    if (typeof assetId !== "string" || !UUID_PATTERN.test(assetId)) return json({ error: "Send the asset ID." }, 400);
    const { data: row, error } = await supabase
      .from("assets")
      .select("issuer, setup_transactions (chain, token_address)")
      .eq("id", assetId)
      .maybeSingle();
    if (error) return json({ error: "The asset could not be read." }, 502);
    if (!row) return json({ error: "No such asset." }, 404);
    const arc = row.setup_transactions.find((entry) => entry.chain === "arc-testnet" && entry.token_address);
    asset = { issuer: getAddress(row.issuer), arcToken: arc?.token_address ? getAddress(arc.token_address) : null };
  }

  const observed = await observe(chain, hash);
  if (!observed) return json({ error: "The transaction was not found on that chain." }, 404);
  const failure = refuse(
    checkTransaction(observed, { kind, expectedChainId: chain.network.id, wallet, asset }),
  );
  if (failure) return failure;
  const saveFailure = await record(supabase, { chain, hash, wallet, kind });
  if (saveFailure) return saveFailure;
  return json({ verified: true, chainId: chain.id, hash, kind }, 200);
}
