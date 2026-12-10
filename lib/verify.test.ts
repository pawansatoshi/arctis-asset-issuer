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

import { describe, expect, it } from "vitest";
import { CROSS_CHAIN_TOKEN_SERVICE, MESSAGE_TRANSMITTER } from "./cctp/config";
import { checkTransaction, isTransactionHash, isVerifyKind, type ObservedTransaction } from "./verify";

const WALLET = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const TOKEN = "0x3333333333333333333333333333333333333333";
const CHAIN_ID = 5042002;

function observed(overrides: Partial<ObservedTransaction> = {}): ObservedTransaction {
  return { chainId: CHAIN_ID, from: WALLET, to: CROSS_CHAIN_TOKEN_SERVICE, receipt: null, ...overrides };
}

const base = { expectedChainId: CHAIN_ID, wallet: WALLET, isDestination: false } as const;

describe("input checks", () => {
  it("accepts only 32-byte hashes and known kinds", () => {
    expect(isTransactionHash(`0x${"ab".repeat(32)}`)).toBe(true);
    expect(isTransactionHash("0x1234")).toBe(false);
    expect(isTransactionHash(42)).toBe(false);
    expect(isVerifyKind("burn")).toBe(true);
    expect(isVerifyKind("drain")).toBe(false);
  });
});

describe("setup and burn", () => {
  it("accepts a pending transaction the wallet sent to the CCTP service", () => {
    expect(checkTransaction(observed(), { ...base, kind: "setup" })).toEqual({ ok: true, wallet: WALLET });
    expect(checkTransaction(observed(), { ...base, kind: "burn" })).toEqual({ ok: true, wallet: WALLET });
  });

  it("rejects a transaction another wallet sent", () => {
    expect(checkTransaction(observed({ from: OTHER }), { ...base, kind: "burn" }).ok).toBe(false);
  });

  it("rejects a transaction on another chain", () => {
    expect(checkTransaction(observed({ chainId: 1 }), { ...base, kind: "setup" }).ok).toBe(false);
  });

  it("rejects a contract creation and calls to unrelated contracts", () => {
    expect(checkTransaction(observed({ to: null }), { ...base, kind: "setup" }).ok).toBe(false);
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "setup" }).ok).toBe(false);
  });

  it("allows a manual delivery for setup but never for a burn", () => {
    const delivery = observed({ to: MESSAGE_TRANSMITTER });
    expect(checkTransaction(delivery, { ...base, kind: "setup" }).ok).toBe(true);
    expect(checkTransaction(delivery, { ...base, kind: "burn" }).ok).toBe(false);
  });

  it("accepts a forwarded delivery for a destination setup step, and records no wallet", () => {
    const forwarded = observed({
      from: OTHER,
      to: OTHER,
      receipt: { status: "success", logAddresses: [MESSAGE_TRANSMITTER] },
    });
    expect(checkTransaction(forwarded, { ...base, kind: "setup", isDestination: true })).toEqual({
      ok: true,
      wallet: null,
    });
    // On Arc a step must always be the wallet's own.
    expect(checkTransaction(forwarded, { ...base, kind: "setup" }).ok).toBe(false);
  });
});

describe("mint", () => {
  const asset = { issuer: WALLET, arcToken: TOKEN } as const;

  it("accepts the issuer calling the asset's token", () => {
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "mint", asset })).toEqual({
      ok: true,
      wallet: WALLET,
    });
  });

  it("rejects a non-issuer, another token, and an asset with no token", () => {
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "mint", asset: { ...asset, issuer: OTHER } }).ok).toBe(false);
    expect(checkTransaction(observed({ to: OTHER }), { ...base, kind: "mint", asset }).ok).toBe(false);
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "mint", asset: { ...asset, arcToken: null } }).ok).toBe(false);
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "mint" }).ok).toBe(false);
  });
});

describe("delivery", () => {
  const landed = (status: "success" | "reverted", logAddresses: `0x${string}`[]) =>
    observed({ from: OTHER, receipt: { status, logAddresses } });

  it("needs a successful receipt with a message transmitter log", () => {
    expect(checkTransaction(landed("success", [MESSAGE_TRANSMITTER]), { ...base, kind: "delivery" }).ok).toBe(true);
    expect(checkTransaction(landed("reverted", [MESSAGE_TRANSMITTER]), { ...base, kind: "delivery" }).ok).toBe(false);
    expect(checkTransaction(landed("success", [TOKEN]), { ...base, kind: "delivery" }).ok).toBe(false);
    expect(checkTransaction(observed({ from: OTHER }), { ...base, kind: "delivery" }).ok).toBe(false);
  });
});
