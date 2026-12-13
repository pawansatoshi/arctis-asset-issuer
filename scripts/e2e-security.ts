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

// Replays a real, finished Arc to Ethereum Sepolia round trip through the verification route and
// the database, and tries to break it. The transactions are the disposable test wallet's, from the
// live run recorded in docs/DELIVERY.md. Needs a running app (APP_URL) and its Supabase, plus
// DEV_PRIVATE_KEY (the wallet that sent them). Writes test rows: use local or throwaway Supabase.
// Run: bun scripts/e2e-security.ts. Prints no key.

import { createClient } from "@supabase/supabase-js";
import { createPublicClient, http, type Hash } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createSiweMessage, generateSiweNonce } from "viem/siwe";
import { ARC_TESTNET, ETHEREUM_SEPOLIA } from "../lib/chains";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const KEY = process.env.DEV_PRIVATE_KEY as `0x${string}` | undefined;
if (!PUBLISHABLE || !SECRET || !KEY) throw new Error("Set the publishable key, secret key and DEV_PRIVATE_KEY");

// The finished run (docs/DELIVERY.md).
const RUN = {
  launch: "0x2002442d953c922f16f0a83a3b103e8572f3538e15e26a5ffa176773d2e2349c",
  remoteDeploySentOnArc: "0x11a5f396da0229c251c944c712efc091c76ecb8a4e651f9df06610b53c60c4bf",
  remoteDeployDeliveredOnSepolia: "0xcf15f70729bc7999393a79a5b0569a41302baabe195dc6ca34606e90f7121608",
  mint: "0xf9948769c894f2e5ad52f172a1246727617a777752c13a6937384b8a8317f56e",
  burnOnArc: "0xf2c76258701a4f0f8947f2094e1e36e081d8c16a8b2d7c8acf71a26e2c76f8e0",
  deliveryOnSepolia: "0xbab91926b9360f28fe08216e6bc6dc013cd0ad2cdbc6381dc19eb9e995fd0471",
  burnOnSepolia: "0x05b2ef9c76cdd6de247f0ad91c33f51c2f4677f87a0eebc1f8584b3450b6c8cc",
  deliveryOnArc: "0xb221d3559fc8d50343c6075e40abfbecc3eb23f86eb66702598709ff5f8b4abb",
} as const satisfies Record<string, Hash>;

let failures = 0;
function check(name: string, passed: boolean, detail = "") {
  if (!passed) failures += 1;
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

const RUN_IP = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

async function signedIn(privateKey: `0x${string}`) {
  const account = privateKeyToAccount(privateKey);
  const client = createClient(SUPABASE_URL, PUBLISHABLE!, { auth: { persistSession: false } });
  const url = new URL(APP_URL);
  const message = createSiweMessage({
    address: account.address,
    chainId: 5042002,
    domain: url.host,
    uri: `${url.origin}/`,
    nonce: generateSiweNonce(),
    version: "1",
    statement: "Sign in to Arctis Asset Issuer to save your assets and their progress.",
    issuedAt: new Date(),
  });
  const signature = await account.signMessage({ message });
  const { data, error } = await client.auth.signInWithWeb3({ chain: "ethereum", message, signature });
  if (error || !data.session) throw new Error(`Sign-in failed: ${error?.message}`);
  return { client, account, token: data.session.access_token };
}

async function verify(token: string | null, body: object, ip = RUN_IP) {
  const response = await fetch(`${APP_URL}/api/verify-transaction`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return response.status;
}

const issuer = await signedIn(KEY);
const stranger = await signedIn(generatePrivateKey());
const admin = createClient(SUPABASE_URL, SECRET!, { auth: { persistSession: false } });
const wallet = issuer.account.address.toLowerCase();

// Token addresses, read from the chain: Arc's from the mint, Sepolia's from its first mint event.
const arcClient = createPublicClient({ chain: ARC_TESTNET.network, transport: http(ARC_TESTNET.network.rpcUrls.default.http[0]) });
const sepoliaClient = createPublicClient({ chain: ETHEREUM_SEPOLIA.network, transport: http(ETHEREUM_SEPOLIA.network.rpcUrls.default.http[0]) });
const arcToken = (await arcClient.getTransaction({ hash: RUN.mint })).to?.toLowerCase();
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
// A public RPC behind a load balancer sometimes answers "not found" for a receipt another node has.
async function receiptWithRetry(client: typeof sepoliaClient, hash: Hash) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await client.getTransactionReceipt({ hash });
    } catch (error) {
      if (attempt >= 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
const sepoliaToken = (await receiptWithRetry(sepoliaClient, RUN.deliveryOnSepolia)).logs
  .find((log) => log.topics[0] === TRANSFER_TOPIC && BigInt(log.topics[1] ?? "0x1") === BigInt(0))
  ?.address.toLowerCase();
if (!arcToken || !sepoliaToken) throw new Error("Could not read the token addresses from the chain");
console.log(`tokens: arc ${arcToken}, sepolia ${sepoliaToken}`);

const assetId = crypto.randomUUID();
const asset = {
  id: assetId,
  issuer: wallet,
  type: "community" as const,
  name: "Security Replay",
  symbol: "SECR",
  description: "Replay of a real round trip through the verification gate",
  decimals: 6,
  cross_chain_id: `0x${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`,
  salt: `0x${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`,
};
check("issuer creates the asset", !(await issuer.client.from("assets").insert(asset)).error);

// 1. Setup: Arc deploy, then Sepolia's remote deploy (sent on Arc) and its matched delivery.
const arcChain = { chainId: "arc-testnet" } as const;
check("Arc deploy verifies on Arc", (await verify(issuer.token, { ...arcChain, hash: RUN.launch, kind: "setup" })) === 200);
check(
  "a remote deploy is not accepted on the network being set up",
  (await verify(issuer.token, { chainId: "ethereum-sepolia", hash: RUN.remoteDeploySentOnArc, kind: "setup" })) === 400,
);
check("remote deploy verifies on Arc", (await verify(issuer.token, { ...arcChain, hash: RUN.remoteDeploySentOnArc, kind: "setup" })) === 200);

const insertStep = (chain: string, step: number, hash: string) =>
  issuer.client.from("setup_transactions").insert({ asset_id: assetId, chain, step, transaction_hash: hash });
const confirm = (chain: string, step: number, hash: string, token: string | null) =>
  issuer.client
    .from("setup_transactions")
    .update({ state: "confirmed", transaction_hash: hash, token_address: token })
    .eq("asset_id", assetId).eq("chain", chain).eq("step", step).select("step");

check("Arc deploy step is recorded", !(await insertStep("arc-testnet", 0, RUN.launch)).error);
check("Arc deploy step confirms with its token", ((await confirm("arc-testnet", 0, RUN.launch, arcToken)).data?.length ?? 0) === 1);
check("remote deploy step is recorded", !(await insertStep("ethereum-sepolia", 0, RUN.remoteDeploySentOnArc)).error);
check("remote deploy step confirms", ((await confirm("ethereum-sepolia", 0, RUN.remoteDeploySentOnArc, null)).data?.length ?? 0) === 1);

const setupDelivery = (hash: string, origin: string = RUN.remoteDeploySentOnArc) => ({
  chainId: "ethereum-sepolia", hash, kind: "setup-delivery", originChainId: "arc-testnet", originHash: origin,
});
check(
  "another transfer's delivery is refused as this deployment's delivery",
  (await verify(issuer.token, setupDelivery(RUN.deliveryOnSepolia))) === 403,
);
check("an unverified origin is refused", (await verify(issuer.token, setupDelivery(RUN.remoteDeployDeliveredOnSepolia, RUN.burnOnArc))) === 403);
const wrongDelivery = await insertStep("ethereum-sepolia", 1, RUN.deliveryOnSepolia);
check("the database refuses the wrong delivery for step 2", !!wrongDelivery.error, wrongDelivery.error?.message.slice(0, 60));
check(
  "Circle forwarder's delivery matches the deployment it carried",
  (await verify(issuer.token, setupDelivery(RUN.remoteDeployDeliveredOnSepolia))) === 200,
);
check("the matched delivery step is recorded", !(await insertStep("ethereum-sepolia", 1, RUN.remoteDeployDeliveredOnSepolia)).error);
check("it confirms with the Sepolia token", ((await confirm("ethereum-sepolia", 1, RUN.remoteDeployDeliveredOnSepolia, sepoliaToken)).data?.length ?? 0) === 1);

// 2. Mint.
check("a stranger cannot verify the issuer's mint", (await verify(stranger.token, { ...arcChain, hash: RUN.mint, kind: "mint", assetId })) === 403);
check("the issuer's mint verifies", (await verify(issuer.token, { ...arcChain, hash: RUN.mint, kind: "mint", assetId })) === 200);
const mint = await issuer.client.rpc("record_issuer_mint", {
  id: crypto.randomUUID(), asset_id: assetId, recipient: wallet, amount: "1000000000", transaction_hash: RUN.mint,
});
check("the mint is recorded", !mint.error, mint.error?.message);
const stolenMint = await stranger.client.rpc("record_issuer_mint", {
  id: crypto.randomUUID(), asset_id: assetId, recipient: stranger.account.address.toLowerCase(), amount: "1", transaction_hash: `0x${"cd".repeat(32)}`,
});
check("a stranger cannot record a mint on the asset", !!stolenMint.error);

// 3. Transfers: Arc to Sepolia, and back.
async function startTransfer(source: string, destination: string, amount: string) {
  const id = crypto.randomUUID();
  const started = await issuer.client.rpc("start_transfer", {
    id, asset_id: assetId, sender: wallet, recipient: wallet, source_chain: source, destination_chain: destination, amount, cross_chain_fee: "0",
  });
  if (started.error) throw new Error(started.error.message);
  return id;
}
const outbound = await startTransfer("arc-testnet", "ethereum-sepolia", "250000000");
const inbound = await startTransfer("ethereum-sepolia", "arc-testnet", "100000000");
const progress = (id: string, changes: object) => issuer.client.from("transfers").update(changes).eq("id", id).select("id");

check("a stranger cannot verify the burn", (await verify(stranger.token, { ...arcChain, hash: RUN.burnOnArc, kind: "burn" })) === 403);
const fakeBurn = await progress(outbound, { state: "source-submitted", source_transaction_hash: RUN.burnOnArc });
check("the database refuses a burn nobody verified", !!fakeBurn.error, fakeBurn.error?.message.slice(0, 60));
check("the burn on Arc verifies", (await verify(issuer.token, { ...arcChain, hash: RUN.burnOnArc, kind: "burn" })) === 200);
check("the outbound burn is recorded", ((await progress(outbound, { state: "source-submitted", source_transaction_hash: RUN.burnOnArc })).data?.length ?? 0) === 1);
check("the burn on Sepolia verifies", (await verify(issuer.token, { chainId: "ethereum-sepolia", hash: RUN.burnOnSepolia, kind: "burn" })) === 200);
check("the inbound burn is recorded", ((await progress(inbound, { state: "source-submitted", source_transaction_hash: RUN.burnOnSepolia })).data?.length ?? 0) === 1);

const delivery = (chainId: string, hash: string, originChainId: string, originHash: string) => ({ chainId, hash, kind: "delivery", originChainId, originHash });
check(
  "a delivery of a different message is refused for this burn",
  (await verify(issuer.token, delivery("ethereum-sepolia", RUN.remoteDeployDeliveredOnSepolia, "arc-testnet", RUN.burnOnArc))) === 403,
);
check(
  "a stranger cannot attach the delivery to the issuer's burn",
  (await verify(stranger.token, delivery("ethereum-sepolia", RUN.deliveryOnSepolia, "arc-testnet", RUN.burnOnArc))) === 403,
);
check(
  "the delivery on Sepolia matches the Arc burn",
  (await verify(issuer.token, delivery("ethereum-sepolia", RUN.deliveryOnSepolia, "arc-testnet", RUN.burnOnArc))) === 200,
);
check(
  "verifying the same delivery again is safe",
  (await verify(issuer.token, delivery("ethereum-sepolia", RUN.deliveryOnSepolia, "arc-testnet", RUN.burnOnArc))) === 200,
);
const crossed = await progress(inbound, { state: "complete", destination_transaction_hash: RUN.deliveryOnSepolia });
check("the database refuses another transfer's delivery on the return transfer", !!crossed.error, crossed.error?.message.slice(0, 60));
check("the outbound delivery is recorded", ((await progress(outbound, { state: "complete", destination_transaction_hash: RUN.deliveryOnSepolia })).data?.length ?? 0) === 1);
check(
  "the return delivery on Arc matches the Sepolia burn",
  (await verify(issuer.token, delivery("arc-testnet", RUN.deliveryOnArc, "ethereum-sepolia", RUN.burnOnSepolia))) === 200,
);
check("the inbound delivery is recorded", ((await progress(inbound, { state: "complete", destination_transaction_hash: RUN.deliveryOnArc })).data?.length ?? 0) === 1);

// 4. Replay: a message nonce or an origin can be recorded once.
const nonceRow = await admin.from("verified_transactions").select("*").eq("transaction_hash", RUN.deliveryOnSepolia).single();
const replay = await admin.from("verified_transactions").insert({
  chain: "ethereum-sepolia", transaction_hash: `0x${"ee".repeat(32)}`, wallet,
  kind: "delivery", origin_chain: "arc-testnet", origin_transaction_hash: `0x${"ff".repeat(32)}`, message_nonce: nonceRow.data?.message_nonce,
});
check("a second delivery cannot reuse a message nonce", replay.error?.code === "23505", replay.error?.message.slice(0, 50));
const secondDelivery = await admin.from("verified_transactions").insert({
  chain: "ethereum-sepolia", transaction_hash: `0x${"11".repeat(32)}`, wallet,
  kind: "delivery", origin_chain: "arc-testnet", origin_transaction_hash: RUN.burnOnArc, message_nonce: `0x${"22".repeat(32)}`,
});
check("a burn cannot have a second delivery", secondDelivery.error?.code === "23505", secondDelivery.error?.message.slice(0, 50));

// 5. RLS and authorization.
const strangerMove = await stranger.client.from("transfers").update({ state: "complete" }).eq("id", outbound).select("id");
check("a stranger cannot change the issuer's transfer", (strangerMove.data?.length ?? 0) === 0);
check("a browser cannot read verified_transactions", ((await issuer.client.from("verified_transactions").select("*")).data?.length ?? 0) === 0);
check("a browser cannot read rate-limit counters", ((await issuer.client.from("api_rate_limits").select("*")).data?.length ?? 0) === 0);
check("a browser cannot call the rate-limit counter", !!(await issuer.client.rpc("hit_rate_limit", { p_bucket: "x", p_limit: 1, p_window_seconds: 60 })).error);
const anon = createClient(SUPABASE_URL, PUBLISHABLE!, { auth: { persistSession: false } });
check("anonymous visitors cannot write", !!(await anon.from("assets").insert({ ...asset, id: crypto.randomUUID(), cross_chain_id: `0x${"01".repeat(32)}`, salt: `0x${"02".repeat(32)}` })).error);
check("no token is refused", (await verify(null, { ...arcChain, hash: RUN.launch, kind: "setup" })) === 401);

// 6. Persistent rate limiting. One address makes anonymous calls until it is refused. A host that
// sets x-forwarded-for itself (Vercel does) ignores the header sent here, so every call counts for
// the caller's real address and the limit is reached sooner. A local server honors the header.
const FLOOD_IP = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
let refusedAt = 0;
for (let call = 1; call <= 75 && !refusedAt; call += 1) {
  if ((await verify(null, { ...arcChain, hash: RUN.launch, kind: "setup" }, FLOOD_IP)) === 429) refusedAt = call;
}
check("an address is refused with 429 once it passes the limit", refusedAt >= 1 && refusedAt <= 61, `refused at ${refusedAt}`);
const hostSetsAddress = refusedAt < 61;
const spoofed = await verify(null, { ...arcChain, hash: RUN.launch, kind: "setup" }, `${FLOOD_IP}9`);
check(
  hostSetsAddress
    ? "changing x-forwarded-for does not escape the limit (the host sets it)"
    : "another address is unaffected (local server honors the header)",
  spoofed === (hostSetsAddress ? 429 : 401),
  `status ${spoofed}`,
);
const counters = await admin.from("api_rate_limits").select("hits").like("bucket", "ip:%").order("hits", { ascending: false }).limit(1);
check("the count is stored in the database", (counters.data?.[0]?.hits ?? 0) >= refusedAt);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
