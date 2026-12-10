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

// Exercises wallet sign-in, the verification route and the database gate against a running app
// (APP_URL) and its Supabase, using the throwaway DEV_PRIVATE_KEY and a real Arc Testnet
// transaction it sent (ARC_TX_HASH). Run: bun scripts/e2e-verify.ts
// Never prints a key. It writes test rows, so point it at local or throwaway Supabase only.

import { createClient } from "@supabase/supabase-js";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createSiweMessage, generateSiweNonce } from "viem/siwe";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const KEY = process.env.DEV_PRIVATE_KEY as `0x${string}` | undefined;
const ARC_TX_HASH = process.env.ARC_TX_HASH as `0x${string}` | undefined;
if (!PUBLISHABLE || !KEY || !ARC_TX_HASH) throw new Error("Set the publishable key, DEV_PRIVATE_KEY and ARC_TX_HASH");

let failures = 0;
function check(name: string, passed: boolean, detail = "") {
  if (!passed) failures += 1;
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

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

async function verify(token: string | null, body: object) {
  const response = await fetch(`${APP_URL}/api/verify-transaction`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return response.status;
}

const issuer = await signedIn(KEY);
check("SIWE sign-in with the test wallet", true, issuer.account.address);
const stranger = await signedIn(generatePrivateKey());

// 1. The route refuses anonymous callers and bad input.
check("no token is refused", (await verify(null, { chainId: "arc-testnet", hash: ARC_TX_HASH, kind: "setup" })) === 401);
check("bad hash is refused", (await verify(issuer.token, { chainId: "arc-testnet", hash: "0x12", kind: "setup" })) === 400);
check("unknown chain is refused", (await verify(issuer.token, { chainId: "mainnet", hash: ARC_TX_HASH, kind: "setup" })) === 400);

// 2. A real transaction sent by someone else is not the stranger's to record.
check(
  "a wallet cannot claim another wallet's transaction",
  (await verify(stranger.token, { chainId: "arc-testnet", hash: ARC_TX_HASH, kind: "setup" })) === 403,
);
// 3. The right wallet and right chain pass. The same hash on the wrong chain does not exist.
check("the sender's real Arc transaction verifies", (await verify(issuer.token, { chainId: "arc-testnet", hash: ARC_TX_HASH, kind: "setup" })) === 200);
check(
  "the same hash on Ethereum Sepolia is not found",
  (await verify(issuer.token, { chainId: "ethereum-sepolia", hash: ARC_TX_HASH, kind: "setup" })) === 404,
);

// 4. The database refuses unverified hashes and lets verified ones in, for the issuer only.
const assetId = crypto.randomUUID();
const salt = `0x${"11".repeat(32)}`;
const crossChainId = `0x${"22".repeat(32)}`;
const asset = {
  id: assetId,
  issuer: issuer.account.address.toLowerCase(),
  type: "community" as const,
  name: "Gate Test",
  symbol: "GATE",
  description: "Verification gate test",
  decimals: 6,
  cross_chain_id: crossChainId,
  salt,
};
const created = await issuer.client.from("assets").insert(asset);
check("issuer can create an asset", !created.error, created.error?.message);
const forged = await stranger.client.from("assets").insert({ ...asset, id: crypto.randomUUID(), cross_chain_id: `0x${"33".repeat(32)}`, salt: `0x${"44".repeat(32)}` });
check("a wallet cannot create an asset as someone else", !!forged.error);

const unverifiedHash = `0x${"ab".repeat(32)}`;
const fake = await issuer.client
  .from("setup_transactions")
  .insert({ asset_id: assetId, chain: "arc-testnet", step: 0, transaction_hash: unverifiedHash });
check("an unverified hash cannot be recorded", !!fake.error, fake.error?.message);

const real = await issuer.client
  .from("setup_transactions")
  .insert({ asset_id: assetId, chain: "arc-testnet", step: 0, transaction_hash: ARC_TX_HASH });
check("a verified hash is recorded", !real.error, real.error?.message);

const again = await issuer.client
  .from("setup_transactions")
  .insert({ asset_id: assetId, chain: "arc-testnet", step: 1, transaction_hash: ARC_TX_HASH });
check("the same hash cannot be recorded twice", !!again.error, again.error?.message);

const direct = await issuer.client
  .from("verified_transactions")
  .insert({ chain: "arc-testnet", transaction_hash: unverifiedHash, wallet: issuer.account.address.toLowerCase(), kind: "setup" });
check("a browser cannot write verification rows itself", !!direct.error, direct.error?.message);
const peek = await issuer.client.from("verified_transactions").select("*");
check("a browser cannot read verification rows", !peek.data?.length);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
