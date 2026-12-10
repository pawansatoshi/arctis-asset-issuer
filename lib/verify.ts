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

import { isAddressEqual, isHex, size, type Address, type Hash } from "viem";
import { CROSS_CHAIN_TOKEN_SERVICE, MESSAGE_TRANSMITTER } from "./cctp/config";

export const VERIFY_KINDS = ["setup", "mint", "burn", "delivery"] as const;
export type VerifyKind = (typeof VERIFY_KINDS)[number];

export function isVerifyKind(value: unknown): value is VerifyKind {
  return typeof value === "string" && (VERIFY_KINDS as readonly string[]).includes(value);
}

export function isTransactionHash(value: unknown): value is Hash {
  return typeof value === "string" && isHex(value, { strict: true }) && size(value) === 32;
}

// What the node reported about the transaction, reduced to what the rules read.
export type ObservedTransaction = {
  chainId: number | undefined;
  from: Address;
  to: Address | null;
  // Null while the transaction is still pending.
  receipt: { status: "success" | "reverted"; logAddresses: Address[] } | null;
};

export type VerifyContext = {
  kind: VerifyKind;
  // The chain the caller named, by its EVM chain ID.
  expectedChainId: number;
  // True on any network but Arc. A remote deployment there is delivered by Circle's forwarder,
  // so a setup step's hash may be a delivery the wallet did not send.
  isDestination: boolean;
  // The signed-in wallet, as Supabase knows it. Never taken from the request body.
  wallet: Address;
  // For a mint: the asset's token on Arc, and the asset's issuer, both read from the database.
  asset?: { issuer: Address; arcToken: Address | null };
};

export type Verdict = { ok: true; wallet: Address | null } | { ok: false; reason: string };

const reject = (reason: string): Verdict => ({ ok: false, reason });

export function checkTransaction(observed: ObservedTransaction, context: VerifyContext): Verdict {
  if (observed.chainId !== undefined && observed.chainId !== context.expectedChainId) {
    return reject("The transaction belongs to a different chain.");
  }
  // A reverted setup step or mint is still a real transaction the app records as reverted, so only
  // a delivery has to have succeeded.

  // A delivery may come from Circle's forwarder, so the sender is not checked. It must have
  // landed and touched CCTP's message transmitter.
  const asDelivery = (): Verdict => {
    if (!observed.receipt) return reject("The delivery has not landed yet.");
    if (observed.receipt.status !== "success") return reject("The delivery reverted.");
    const touched = observed.receipt.logAddresses.some((address) => isAddressEqual(address, MESSAGE_TRANSMITTER));
    return touched ? { ok: true, wallet: null } : reject("The transaction is not a CCTP delivery.");
  };
  if (context.kind === "delivery") return asDelivery();
  if (context.kind === "setup" && context.isDestination && !isAddressEqual(observed.from, context.wallet)) {
    return asDelivery();
  }

  if (!isAddressEqual(observed.from, context.wallet)) {
    return reject("The signed-in wallet did not send this transaction.");
  }
  if (!observed.to) return reject("The transaction deploys a contract directly, which the app never does.");

  if (context.kind === "mint") {
    const { asset } = context;
    if (!asset?.arcToken) return reject("The asset has no token on Arc yet.");
    if (!isAddressEqual(asset.issuer, context.wallet)) return reject("Only the issuer can record a mint.");
    return isAddressEqual(observed.to, asset.arcToken)
      ? { ok: true, wallet: context.wallet }
      : reject("The transaction did not call the asset's token.");
  }

  // Setup steps go to the CCTP service, or to the message transmitter when the wallet delivers a
  // remote deployment itself. A burn is a crossChainTransfer on the service.
  const allowed: Address[] =
    context.kind === "burn"
      ? [CROSS_CHAIN_TOKEN_SERVICE]
      : [CROSS_CHAIN_TOKEN_SERVICE, MESSAGE_TRANSMITTER];
  return allowed.some((address) => isAddressEqual(observed.to as Address, address))
    ? { ok: true, wallet: context.wallet }
    : reject("The transaction did not call a CCTP contract.");
}
