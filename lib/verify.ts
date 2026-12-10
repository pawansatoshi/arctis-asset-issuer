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

// The rules the server applies to a transaction hash before the database may record it. Pure, so
// the route handler only fetches the transaction and this decides.

import { decodeFunctionData, isAddressEqual, isHex, size, type Address, type Hash, type Hex } from "viem";
import { MESSAGE_RECEIVED_TOPIC, messageTransmitterAbi } from "./cctp/abis";
import { messageNonce } from "./cctp/encoding";
import { CROSS_CHAIN_TOKEN_SERVICE, MESSAGE_TRANSMITTER } from "./cctp/config";

// "setup" is a transaction the wallet sends: the token deploy on Arc, or the remote deploy sent
// from Arc. "setup-delivery" and "delivery" land on the other network and are matched to the
// transaction that sent their message.
export const VERIFY_KINDS = ["setup", "setup-delivery", "mint", "burn", "delivery"] as const;
export type VerifyKind = (typeof VERIFY_KINDS)[number];
export type DeliveryKind = Extract<VerifyKind, "setup-delivery" | "delivery">;

export function isVerifyKind(value: unknown): value is VerifyKind {
  return typeof value === "string" && (VERIFY_KINDS as readonly string[]).includes(value);
}

export function isDeliveryKind(kind: VerifyKind): kind is DeliveryKind {
  return kind === "setup-delivery" || kind === "delivery";
}

export function isTransactionHash(value: unknown): value is Hash {
  return typeof value === "string" && isHex(value, { strict: true }) && size(value) === 32;
}

export type ObservedLog = { address: Address; topics: readonly Hex[] };

// What the node reported about the transaction, reduced to what the rules read.
export type ObservedTransaction = {
  chainId: number | undefined;
  from: Address;
  to: Address | null;
  // The calldata, which shows what a still-pending transaction was sent to do.
  input: Hex;
  // Null while the transaction is still pending.
  receipt: { status: "success" | "reverted"; logs: ObservedLog[] } | null;
};

export type VerifyContext = {
  kind: Exclude<VerifyKind, DeliveryKind>;
  // The chain the caller named, by its EVM chain ID.
  expectedChainId: number;
  // The signed-in wallet, as Supabase knows it. Never taken from the request body.
  wallet: Address;
  // For a mint: the asset's token on Arc, and the asset's issuer, both read from the database.
  asset?: { issuer: Address; arcToken: Address | null };
};

export type Verdict = { ok: true } | { ok: false; reason: string };

const reject = (reason: string): Verdict => ({ ok: false, reason });

// A transaction the wallet sent: a setup step on Arc, a mint, or a burn.
export function checkTransaction(observed: ObservedTransaction, context: VerifyContext): Verdict {
  if (observed.chainId !== undefined && observed.chainId !== context.expectedChainId) {
    return reject("The transaction belongs to a different chain.");
  }
  // A reverted setup step or mint is still a real transaction the app records as reverted, so only
  // a delivery has to have succeeded.
  if (!isAddressEqual(observed.from, context.wallet)) {
    return reject("The signed-in wallet did not send this transaction.");
  }
  if (!observed.to) return reject("The transaction deploys a contract directly, which the app never does.");

  if (context.kind === "mint") {
    const { asset } = context;
    if (!asset?.arcToken) return reject("The asset has no token on Arc yet.");
    if (!isAddressEqual(asset.issuer, context.wallet)) return reject("Only the issuer can record a mint.");
    return isAddressEqual(observed.to, asset.arcToken)
      ? { ok: true }
      : reject("The transaction did not call the asset's token.");
  }

  // Setup steps and burns both go to the CCTP service: deployCrossChainToken,
  // deployRemoteCrossChainToken and crossChainTransfer.
  return isAddressEqual(observed.to, CROSS_CHAIN_TOKEN_SERVICE)
    ? { ok: true }
    : reject("The transaction did not call the CCTP service.");
}

// What the origin message says, read from Circle's attestation service, not from the caller.
export type OriginMessage = {
  nonce: Hex;
  sourceDomain: number;
  destinationDomain: number;
};

export type DeliveryContext = {
  expectedChainId: number;
  // The signed-in wallet. Only a delivery it sent itself can be accepted before it succeeds.
  wallet: Address;
  // The CCTP domains of the origin chain and the chain the delivery landed on.
  originDomain: number;
  deliveryDomain: number;
  message: OriginMessage;
};

// The nonce of the message a receiveMessage call carries, or null when the calldata is anything else.
function deliveredNonce(input: Hex): Hex | null {
  try {
    const call = decodeFunctionData({ abi: messageTransmitterAbi, data: input });
    if (call.functionName !== "receiveMessage") return null;
    return messageNonce(call.args[0]);
  } catch {
    return null;
  }
}

// A delivery counts when CCTP's message transmitter logged the nonce of the origin's own message,
// so a delivery of some other message fails whoever sent it. The wallet's own receiveMessage may
// still be pending, or may have reverted for a reason the app reports and retries, so it is also
// accepted when its calldata carries that nonce. Nobody else's unfinished transaction is.
export function checkDelivery(observed: ObservedTransaction, context: DeliveryContext): Verdict {
  if (observed.chainId !== undefined && observed.chainId !== context.expectedChainId) {
    return reject("The delivery belongs to a different chain.");
  }
  const { message } = context;
  if (message.sourceDomain !== context.originDomain) return reject("The message came from a different network.");
  if (message.destinationDomain !== context.deliveryDomain) {
    return reject("The message was not addressed to this network.");
  }
  const nonce = message.nonce.toLowerCase();
  if (observed.receipt?.status === "success") {
    const received = observed.receipt.logs.some(
      (log) =>
        isAddressEqual(log.address, MESSAGE_TRANSMITTER) &&
        log.topics[0]?.toLowerCase() === MESSAGE_RECEIVED_TOPIC.toLowerCase() &&
        log.topics[2]?.toLowerCase() === nonce,
    );
    return received ? { ok: true } : reject("The transaction did not deliver this message.");
  }
  const ownCall =
    observed.to !== null &&
    isAddressEqual(observed.to, MESSAGE_TRANSMITTER) &&
    isAddressEqual(observed.from, context.wallet) &&
    deliveredNonce(observed.input)?.toLowerCase() === nonce;
  if (ownCall) return { ok: true };
  return reject(
    observed.receipt ? "The delivery reverted." : "The delivery has not landed, and is not this wallet's own.",
  );
}
