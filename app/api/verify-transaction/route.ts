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

import { createClient } from "@supabase/supabase-js";
import { createPublicClient, getAddress, http, isAddress, type Address } from "viem";
import { ARC_TESTNET, CHAINS, type ChainId } from "@/lib/chains";
import {
  checkTransaction,
  isTransactionHash,
  isVerifyKind,
  type ObservedTransaction,
} from "@/lib/verify";

export const dynamic = "force-dynamic";

const WALLET_IDENTITY_PREFIX = "web3:ethereum:";
// A just-sent transaction can take a moment to reach this server's RPC node.
const LOOKUP_ATTEMPTS = 6;
const LOOKUP_DELAY_MS = 1_500;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: Record<string, unknown>, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function serverClient() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret || !url.startsWith("http")) return null;
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function POST(request: Request) {
  const supabase = serverClient();
  if (!supabase) return json({ error: "The server is missing its Supabase settings." }, 500);

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in first." }, 401);
  const { data: auth, error: authError } = await supabase.auth.getUser(token);
  if (authError || !auth.user) return json({ error: "Your session is not valid." }, 401);
  const identity = auth.user.identities?.find((entry) => entry.id.startsWith(WALLET_IDENTITY_PREFIX));
  const walletText = identity?.id.slice(WALLET_IDENTITY_PREFIX.length);
  if (!walletText || !isAddress(walletText)) return json({ error: "Sign in with a wallet." }, 401);
  const wallet = getAddress(walletText);

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) return json({ error: "Send a JSON body." }, 400);
  const { chainId, hash, kind, assetId } = body as Record<string, unknown>;
  const chain = CHAINS.find((candidate) => candidate.id === chainId);
  if (!chain) return json({ error: "Unknown chain." }, 400);
  if (!isTransactionHash(hash)) return json({ error: "Not a transaction hash." }, 400);
  if (!isVerifyKind(kind)) return json({ error: "Unknown kind." }, 400);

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

  const client = createPublicClient({ chain: chain.network, transport: http(chain.network.rpcUrls.default.http[0]) });
  let nodeChainId: number;
  try {
    nodeChainId = await client.getChainId();
  } catch {
    return json({ error: "The chain's RPC did not answer." }, 502);
  }
  if (nodeChainId !== chain.network.id) {
    return json({ error: "The RPC serves a different chain than the one named." }, 502);
  }

  // Look the transaction up, waiting briefly for a just-sent one to reach the node.
  let observed: ObservedTransaction | null = null;
  for (let attempt = 0; attempt < LOOKUP_ATTEMPTS && !observed; attempt += 1) {
    try {
      const transaction = await client.getTransaction({ hash });
      const receipt = await client.getTransactionReceipt({ hash }).catch(() => null);
      observed = {
        chainId: transaction.chainId,
        from: transaction.from,
        to: transaction.to,
        receipt: receipt && {
          status: receipt.status,
          logAddresses: receipt.logs.map((log) => log.address),
        },
      };
    } catch {
      await sleep(LOOKUP_DELAY_MS);
    }
  }
  if (!observed) return json({ error: "The transaction was not found on that chain." }, 404);

  const verdict = checkTransaction(observed, {
    kind,
    expectedChainId: chain.network.id,
    isDestination: chain.id !== ARC_TESTNET.id,
    wallet,
    asset,
  });
  if (!verdict.ok) return json({ error: verdict.reason }, 403);

  const { error: saveError } = await supabase.from("verified_transactions").upsert(
    {
      chain: chain.id satisfies ChainId,
      transaction_hash: hash.toLowerCase(),
      wallet: verdict.wallet?.toLowerCase() ?? null,
      kind,
    },
    { onConflict: "chain,transaction_hash", ignoreDuplicates: true },
  );
  if (saveError) return json({ error: "The check passed but could not be saved." }, 500);
  return json({ verified: true, chainId: chain.id, hash, kind }, 200);
}
