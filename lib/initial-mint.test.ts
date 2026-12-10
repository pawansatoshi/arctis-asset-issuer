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

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkInitialQuantity,
  clearIntent,
  expectedSupply,
  INITIAL_MINT_PRESETS,
  parseIntent,
  presetsFor,
  readIntent,
  saveIntent,
  type MintIntent,
} from "./initial-mint";

const ISSUER = "0x2cD8014c6BF6a8acF7f63626B12FC0F632399FfC";
const OTHER = "0x1111111111111111111111111111111111111111";

describe("checkInitialQuantity", () => {
  it("converts to exact base units without floating point", () => {
    expect(checkInitialQuantity("1000000", 18)).toEqual({ ok: true, amount: BigInt("1000000000000000000000000") });
    expect(checkInitialQuantity("1000000", 6)).toEqual({ ok: true, amount: BigInt(1_000_000_000_000) });
    expect(checkInitialQuantity("1000000000", 18)).toEqual({ ok: true, amount: BigInt(10) ** BigInt(27) });
    // 0.1 + 0.2 style traps: 18 decimals keeps every digit.
    expect(checkInitialQuantity("0.123456789012345678", 18)).toEqual({ ok: true, amount: BigInt("123456789012345678") });
    expect(checkInitialQuantity("5", 0)).toEqual({ ok: true, amount: BigInt(5) });
  });

  it("accepts thousands separators and trailing spaces, and nothing else", () => {
    expect(checkInitialQuantity(" 1,000,000 ", 18).ok).toBe(true);
    expect(checkInitialQuantity("1 000", 6)).toEqual({ ok: true, amount: BigInt(1_000_000_000) });
    for (const text of ["1e6", "-5", "+5", "0x10", "1.2.3", "abc", "1_000", "١٠٠", "Infinity"]) {
      expect(checkInitialQuantity(text, 18), text).toEqual({ ok: false, problem: "invalid" });
    }
  });

  it("refuses a fraction the token cannot hold instead of rounding it", () => {
    expect(checkInitialQuantity("1.1234567", 6)).toEqual({ ok: false, problem: "tooManyDecimals" });
    expect(checkInitialQuantity("1.5", 0)).toEqual({ ok: false, problem: "tooManyDecimals" });
  });

  it("refuses empty, zero and amounts past uint256", () => {
    expect(checkInitialQuantity("", 18)).toEqual({ ok: false, problem: "empty" });
    expect(checkInitialQuantity("   ", 18)).toEqual({ ok: false, problem: "empty" });
    expect(checkInitialQuantity("0", 18)).toEqual({ ok: false, problem: "zero" });
    expect(checkInitialQuantity("0.000", 18)).toEqual({ ok: false, problem: "zero" });
    expect(checkInitialQuantity("9".repeat(80), 0)).toEqual({ ok: false, problem: "tooLarge" });
    // The largest whole-token count that still fits at 18 decimals is allowed.
    expect(checkInitialQuantity("115792089237316195423570985008687907853269984665640564039457", 18).ok).toBe(true);
    expect(checkInitialQuantity("115792089237316195423570985008687907853269984665640564039458", 18)).toEqual({
      ok: false,
      problem: "tooLarge",
    });
  });

  it("keeps a typed quantity exactly, with no silent truncation", () => {
    const result = checkInitialQuantity("123456789012345678901234567890", 0);
    expect(result).toEqual({ ok: true, amount: BigInt("123456789012345678901234567890") });
  });
});

describe("presetsFor", () => {
  it("offers 1,000 up to 1,000,000,000 whole tokens in base units", () => {
    expect(INITIAL_MINT_PRESETS).toEqual([1_000, 100_000, 1_000_000, 10_000_000, 1_000_000_000]);
    const presets = presetsFor(18);
    expect(presets.map((preset) => preset.whole)).toEqual([...INITIAL_MINT_PRESETS]);
    expect(presets.at(-1)?.amount).toBe(BigInt(10) ** BigInt(27));
    expect(presets.every((preset) => preset.allowed)).toBe(true);
  });

  it("matches the exact parser for every decimals value the app allows", () => {
    for (let decimals = 0; decimals <= 18; decimals += 1) {
      for (const preset of presetsFor(decimals)) {
        expect(checkInitialQuantity(String(preset.whole), decimals)).toEqual({ ok: true, amount: preset.amount });
      }
    }
  });
});

describe("expectedSupply", () => {
  it("adds the mint to the supply that exists", () => {
    expect(expectedSupply(BigInt(0), BigInt(5))).toBe(BigInt(5));
    expect(expectedSupply(BigInt(7), BigInt(5))).toBe(BigInt(12));
  });
});

describe("saved intent", () => {
  const intent: MintIntent = {
    operationId: "11111111-1111-4111-8111-111111111111",
    assetId: "22222222-2222-4222-8222-222222222222",
    issuer: ISSUER,
    chainId: "arc-testnet",
    recipient: ISSUER,
    amount: "1000000000000000000000000",
    symbol: "ARCTIS",
    decimals: 18,
  };

  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    });
  });

  it("comes back for the issuer it was saved for, and only that issuer", () => {
    saveIntent(intent);
    expect(readIntent(intent.assetId, ISSUER)).toEqual(intent);
    expect(readIntent(intent.assetId, OTHER)).toBeNull();
    expect(readIntent("33333333-3333-4333-8333-333333333333", ISSUER)).toBeNull();
  });

  it("is gone once cleared", () => {
    saveIntent(intent);
    clearIntent(intent.assetId);
    expect(readIntent(intent.assetId, ISSUER)).toBeNull();
  });

  it("reads a damaged or tampered entry as no intent", () => {
    localStorage.setItem(`initial-mint:${intent.assetId}`, "{not json");
    expect(readIntent(intent.assetId, ISSUER)).toBeNull();
    for (const patch of [{ amount: "0" }, { amount: "-5" }, { amount: "1.5" }, { decimals: 99 }, { chainId: "ethereum-sepolia" }, { recipient: "nope" }]) {
      localStorage.setItem(`initial-mint:${intent.assetId}`, JSON.stringify({ ...intent, ...patch }));
      expect(readIntent(intent.assetId, ISSUER), JSON.stringify(patch)).toBeNull();
    }
    // An entry stored under one asset's key but naming another asset is not trusted.
    localStorage.setItem(`initial-mint:${intent.assetId}`, JSON.stringify({ ...intent, assetId: "44444444-4444-4444-8444-444444444444" }));
    expect(readIntent(intent.assetId, ISSUER)).toBeNull();
  });

  it("throws on a malformed entry when parsed directly", () => {
    expect(() => parseIntent(JSON.stringify({ ...intent, amount: "abc" }))).toThrow("bad amount");
  });

  it("reads as no intent when the store refuses", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
    });
    expect(readIntent(intent.assetId, ISSUER)).toBeNull();
  });
});
