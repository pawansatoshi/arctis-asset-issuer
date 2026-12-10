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

// The optional first mint chosen in the launch wizard. A launch always deploys with a supply of
// zero. The mint is a second transaction the issuer confirms separately, so the choice is kept as
// an intent that survives a reload or a trip to the wallet app, and is never sent on its own.
//
// What bounds a mint: the token's own total supply is a uint256, and nothing else. CCTP's rate
// limit (1,000,000 whole tokens by default) caps what one transfer between networks may move, not
// what the issuer may mint, and no maximum supply is set. A simulated issuer mint of one billion
// whole tokens at 18 decimals passed on Arc Testnet, and only an overflow of uint256 reverted.

import { getAddress, isAddress, isAddressEqual, maxUint256, parseUnits, type Address } from "viem";
import { storedField } from "./stored";

export type InitialMintMode = "zero" | "initial";

// Whole tokens, as offered in the wizard.
export const INITIAL_MINT_PRESETS = [1_000, 100_000, 1_000_000, 10_000_000, 1_000_000_000] as const;

export type QuantityProblem = "empty" | "invalid" | "tooManyDecimals" | "zero" | "tooLarge";

export type QuantityCheck = { ok: true; amount: bigint } | { ok: false; problem: QuantityProblem };

// What a person types or pastes: digits with optional thousands commas or spaces, and an optional
// fraction. Anything else is refused, never cleaned up, so the amount shown is the amount minted.
const QUANTITY_PATTERN = /^\d[\d, ]*(\.\d*)?$|^\.\d+$/;

// The exact base-unit amount for the text, or why it can't be one. Integer arithmetic only: the
// text goes straight to viem's parseUnits, and a fraction longer than the token's decimals is an
// error rather than a rounding.
export function checkInitialQuantity(text: string, decimals: number): QuantityCheck {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: false, problem: "empty" };
  if (!QUANTITY_PATTERN.test(trimmed)) return { ok: false, problem: "invalid" };
  const plain = trimmed.replace(/[, ]/g, "");
  const [, fraction = ""] = plain.split(".");
  if (fraction.length > decimals) return { ok: false, problem: "tooManyDecimals" };
  const amount = parseUnits(plain.endsWith(".") ? plain.slice(0, -1) : plain, decimals);
  if (amount === BigInt(0)) return { ok: false, problem: "zero" };
  if (amount > maxUint256) return { ok: false, problem: "tooLarge" };
  return { ok: true, amount };
}

export type Preset = { whole: number; amount: bigint; allowed: boolean };

// Each preset in base units for the token's decimals. A preset the token can't hold is disabled
// rather than hidden, so the wizard can say why.
export function presetsFor(decimals: number): Preset[] {
  return INITIAL_MINT_PRESETS.map((whole) => {
    const amount = BigInt(whole) * BigInt(10) ** BigInt(decimals);
    return { whole, amount, allowed: amount <= maxUint256 };
  });
}

// The supply after the mint, from a supply that starts at zero.
export function expectedSupply(currentSupply: bigint, minted: bigint) {
  return currentSupply + minted;
}

// What the browser keeps between the wizard and the mint. Bound to one issuer, one asset, one
// chain, one amount and one operation ID: the same ID the mint is recorded under, so a retry can
// only ever record the same mint.
export type MintIntent = {
  operationId: string;
  assetId: string;
  issuer: Address;
  chainId: "arc-testnet";
  recipient: Address;
  // Base units, as text, because a uint256 doesn't fit in a JSON number.
  amount: string;
  symbol: string;
  decimals: number;
};

const INTENT_PREFIX = "initial-mint:";

function intentKey(assetId: string) {
  return `${INTENT_PREFIX}${assetId}`;
}

function text(entry: unknown, key: string) {
  const value = storedField(entry, key);
  if (typeof value !== "string") throw new Error(`The saved initial mint is missing its ${key}`);
  return value;
}

export function parseIntent(raw: string): MintIntent {
  const entry: unknown = JSON.parse(raw);
  const issuer = text(entry, "issuer");
  const recipient = text(entry, "recipient");
  if (!isAddress(issuer) || !isAddress(recipient)) throw new Error("The saved initial mint has a bad address");
  const amount = text(entry, "amount");
  if (!/^\d+$/.test(amount) || BigInt(amount) === BigInt(0) || BigInt(amount) > maxUint256) {
    throw new Error("The saved initial mint has a bad amount");
  }
  const decimals = storedField(entry, "decimals");
  if (typeof decimals !== "number" || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error("The saved initial mint has bad decimals");
  }
  if (text(entry, "chainId") !== "arc-testnet") throw new Error("The saved initial mint is for another network");
  return {
    operationId: text(entry, "operationId"),
    assetId: text(entry, "assetId"),
    issuer: getAddress(issuer),
    chainId: "arc-testnet",
    recipient: getAddress(recipient),
    amount,
    symbol: text(entry, "symbol"),
    decimals,
  };
}

const CHANGE_EVENT = "initial-mint-change";

function announceChange() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function saveIntent(intent: MintIntent) {
  localStorage.setItem(intentKey(intent.assetId), JSON.stringify(intent));
  announceChange();
}

// The stored text for the asset, or null when there's none or the store can't be read.
export function readStoredIntent(assetId: string): string | null {
  try {
    return localStorage.getItem(intentKey(assetId));
  } catch {
    return null;
  }
}

// The intent in the text, only when it belongs to the signed-in issuer and names the asset it is
// stored under. Another account, a damaged entry or an unreadable store all read as no intent,
// so nothing is ever minted on the strength of someone else's or a corrupted record.
export function intentFrom(raw: string | null, assetId: string, issuer: Address): MintIntent | null {
  if (raw === null) return null;
  try {
    const intent = parseIntent(raw);
    return intent.assetId === assetId && isAddressEqual(intent.issuer, issuer) ? intent : null;
  } catch {
    return null;
  }
}

export function readIntent(assetId: string, issuer: Address): MintIntent | null {
  return intentFrom(readStoredIntent(assetId), assetId, issuer);
}

export function clearIntent(assetId: string) {
  try {
    localStorage.removeItem(intentKey(assetId));
  } catch {
    // Nothing to clear when the store can't be reached.
  }
  announceChange();
}

// For useSyncExternalStore: other tabs write through the storage event, this tab through ours.
export function subscribeToIntents(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
