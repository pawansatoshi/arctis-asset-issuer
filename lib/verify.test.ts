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

import { concatHex, encodeFunctionData, numberToHex, padHex, type Address, type Hex } from "viem";
import { describe, expect, it } from "vitest";
import { MESSAGE_RECEIVED_TOPIC, messageTransmitterAbi } from "./cctp/abis";
import { CROSS_CHAIN_TOKEN_SERVICE, MESSAGE_TRANSMITTER } from "./cctp/config";
import { clientAddress, withinLimit } from "./rate-limit";
import {
  checkDelivery,
  checkTransaction,
  isDeliveryKind,
  isTransactionHash,
  isVerifyKind,
  type DeliveryContext,
  type ObservedTransaction,
} from "./verify";

const WALLET = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const TOKEN = "0x3333333333333333333333333333333333333333";
const FORWARDER = "0x4444444444444444444444444444444444444444";
const CHAIN_ID = 5042002;

function observed(overrides: Partial<ObservedTransaction> = {}): ObservedTransaction {
  return { chainId: CHAIN_ID, from: WALLET, to: CROSS_CHAIN_TOKEN_SERVICE, input: "0x", receipt: null, ...overrides };
}

const base = { expectedChainId: CHAIN_ID, wallet: WALLET } as const;

describe("input checks", () => {
  it("accepts only 32-byte hashes and known kinds", () => {
    expect(isTransactionHash(`0x${"ab".repeat(32)}`)).toBe(true);
    expect(isTransactionHash("0x1234")).toBe(false);
    expect(isTransactionHash(42)).toBe(false);
    expect(isVerifyKind("burn")).toBe(true);
    expect(isVerifyKind("setup-delivery")).toBe(true);
    expect(isVerifyKind("drain")).toBe(false);
    expect(isDeliveryKind("delivery")).toBe(true);
    expect(isDeliveryKind("burn")).toBe(false);
  });
});

describe("setup and burn", () => {
  it("accepts a pending transaction the wallet sent to the CCTP service", () => {
    expect(checkTransaction(observed(), { ...base, kind: "setup" })).toEqual({ ok: true });
    expect(checkTransaction(observed(), { ...base, kind: "burn" })).toEqual({ ok: true });
  });

  it("rejects a transaction another wallet sent", () => {
    expect(checkTransaction(observed({ from: OTHER }), { ...base, kind: "burn" }).ok).toBe(false);
  });

  it("rejects a transaction on another chain", () => {
    expect(checkTransaction(observed({ chainId: 1 }), { ...base, kind: "setup" }).ok).toBe(false);
  });

  it("rejects a contract creation and calls to anything but the CCTP service", () => {
    expect(checkTransaction(observed({ to: null }), { ...base, kind: "setup" }).ok).toBe(false);
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "setup" }).ok).toBe(false);
    // The message transmitter is a delivery, matched to its message, never a wallet transaction.
    expect(checkTransaction(observed({ to: MESSAGE_TRANSMITTER }), { ...base, kind: "setup" }).ok).toBe(false);
  });
});

describe("mint", () => {
  const asset = { issuer: WALLET, arcToken: TOKEN } as const;

  it("accepts the issuer calling the asset's token", () => {
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "mint", asset })).toEqual({ ok: true });
  });

  it("rejects a non-issuer, another token, and an asset with no token", () => {
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "mint", asset: { ...asset, issuer: OTHER } }).ok).toBe(false);
    expect(checkTransaction(observed({ to: OTHER }), { ...base, kind: "mint", asset }).ok).toBe(false);
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "mint", asset: { ...asset, arcToken: null } }).ok).toBe(false);
    expect(checkTransaction(observed({ to: TOKEN }), { ...base, kind: "mint" }).ok).toBe(false);
  });
});

// A CCTP MessageV2: version, source domain, destination domain, nonce, then a zeroed header body.
function messageWith(nonce: Hex, source = 26, destination = 0) {
  const header = concatHex([numberToHex(1, { size: 4 }), numberToHex(source, { size: 4 }), numberToHex(destination, { size: 4 }), nonce]);
  return padHex(header, { size: 160, dir: "right" });
}

const NONCE = `0x${"aa".repeat(32)}` as const;
const OTHER_NONCE = `0x${"bb".repeat(32)}` as const;
const delivery: DeliveryContext = {
  ...base,
  originDomain: 26,
  deliveryDomain: 0,
  message: { nonce: NONCE, sourceDomain: 26, destinationDomain: 0 },
};

function received(nonce: Hex, address: Address = MESSAGE_TRANSMITTER) {
  return { address, topics: [MESSAGE_RECEIVED_TOPIC as Hex, padHex(FORWARDER), nonce, numberToHex(2000, { size: 32 })] };
}

function landed(logs: ReturnType<typeof received>[], status: "success" | "reverted" = "success") {
  return observed({ from: FORWARDER, to: MESSAGE_TRANSMITTER, receipt: { status, logs } });
}

describe("delivery matched to its burn", () => {
  it("accepts a forwarder's delivery that logged the origin's nonce", () => {
    expect(checkDelivery(landed([received(NONCE)]), delivery)).toEqual({ ok: true });
  });

  it("rejects a delivery of a different message, so one transfer's delivery can't close another", () => {
    expect(checkDelivery(landed([received(OTHER_NONCE)]), delivery).ok).toBe(false);
  });

  it("rejects the right nonce logged by some other contract", () => {
    expect(checkDelivery(landed([received(NONCE, TOKEN)]), delivery).ok).toBe(false);
  });

  it("rejects a delivery with no matching log, and one that reverted", () => {
    expect(checkDelivery(landed([]), delivery).ok).toBe(false);
    expect(checkDelivery(landed([received(NONCE)], "reverted"), delivery).ok).toBe(false);
  });

  it("rejects a message from or to the wrong network", () => {
    expect(checkDelivery(landed([received(NONCE)]), { ...delivery, message: { ...delivery.message, sourceDomain: 6 } }).ok).toBe(false);
    expect(checkDelivery(landed([received(NONCE)]), { ...delivery, message: { ...delivery.message, destinationDomain: 6 } }).ok).toBe(false);
  });

  it("rejects a delivery on another chain", () => {
    expect(checkDelivery({ ...landed([received(NONCE)]), chainId: 1 }, delivery).ok).toBe(false);
  });

  const pendingCall = (nonce: Hex, from: Address) =>
    observed({
      from,
      to: MESSAGE_TRANSMITTER,
      input: encodeFunctionData({ abi: messageTransmitterAbi, functionName: "receiveMessage", args: [messageWith(nonce), "0x1234"] }),
    });

  it("accepts the wallet's own pending receiveMessage carrying the origin's nonce", () => {
    expect(checkDelivery(pendingCall(NONCE, WALLET), delivery)).toEqual({ ok: true });
  });

  it("rejects a pending receiveMessage for another message, or sent by another wallet", () => {
    expect(checkDelivery(pendingCall(OTHER_NONCE, WALLET), delivery).ok).toBe(false);
    expect(checkDelivery(pendingCall(NONCE, OTHER), delivery).ok).toBe(false);
  });

  it("rejects a pending call that is not receiveMessage", () => {
    expect(checkDelivery(observed({ to: MESSAGE_TRANSMITTER, input: "0xdeadbeef" }), delivery).ok).toBe(false);
  });
});

describe("rate limiting", () => {
  const caller = (result: { data: boolean | null; error: { message: string } | null }) => ({
    rpc: async () => result,
  });

  it("reads the first forwarded address and cleans odd characters", () => {
    expect(clientAddress(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
    expect(clientAddress(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientAddress(new Headers())).toBe("unknown");
    expect(clientAddress(new Headers({ "x-forwarded-for": "a b;c'd" }))).toBe("a_b_c_d");
  });

  it("allows while the database says so, and fails closed otherwise", async () => {
    expect(await withinLimit(caller({ data: true, error: null }), "ip:x", 5)).toBe(true);
    expect(await withinLimit(caller({ data: false, error: null }), "ip:x", 5)).toBe(false);
    expect(await withinLimit(caller({ data: null, error: { message: "down" } }), "ip:x", 5)).toBe(false);
    expect(await withinLimit(caller({ data: null, error: null }), "ip:x", 5)).toBe(false);
  });

  it("passes its bucket, limit and window to the counter", async () => {
    const calls: unknown[] = [];
    await withinLimit({ rpc: async (_name, args) => (calls.push(args), { data: true, error: null }) }, "wallet:0xabc", 30, 60);
    expect(calls).toEqual([{ p_bucket: "wallet:0xabc", p_limit: 30, p_window_seconds: 60 }]);
  });
});
