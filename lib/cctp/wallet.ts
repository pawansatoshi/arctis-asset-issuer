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

import type { Address, Hash, PublicClient, ReplacementReason } from "viem";
import type { Config } from "wagmi";
import { getPublicClient, getWalletClient, switchChain } from "wagmi/actions";
import type { Chain } from "@/lib/chains";

function switchMessage(chain: Chain) {
  return `Switch your wallet to ${chain.name} to continue`;
}

export type SwitchFailure = "rejected" | "unsupported" | "other";

// Why a network switch or add request failed, from the codes wallets answer with: 4001 is the
// user declining, and 4200 or -32601 mean the wallet has no such method (some WalletConnect
// wallets switch only from their own app). Wallet error text varies, so the text is a fallback.
export function classifySwitchFailure(error: unknown): SwitchFailure {
  const seen = new Set<unknown>();
  for (let current: unknown = error; typeof current === "object" && current !== null && !seen.has(current); ) {
    seen.add(current);
    const { code, message, cause } = current as { code?: unknown; message?: unknown; cause?: unknown };
    if (code === 4001 || code === "ACTION_REJECTED") return "rejected";
    if (code === 4200 || code === -32601) return "unsupported";
    if (typeof message === "string") {
      if (/user (rejected|denied|declined)|rejected the request|request rejected/i.test(message)) return "rejected";
      if (/not support|unsupported method|method not found|does not exist/i.test(message)) return "unsupported";
    }
    current = cause;
  }
  return "other";
}

function switchError(chain: Chain, error: unknown) {
  const reason = {
    rejected: "You declined the network request in your wallet.",
    unsupported: `Your wallet can't switch networks from here. Open it and switch to ${chain.name} yourself.`,
    other: "",
  }[classifySwitchFailure(error)];
  return new Error(`${switchMessage(chain)}${reason ? `. ${reason}` : ""}`, { cause: error });
}

// The connected wallet, on the given chain. Asks the wallet to switch first (adding the network
// when the wallet doesn't know it), then asks the wallet itself which chain it is on, and refuses
// to hand back a wallet that's still somewhere else, so nothing is ever signed on the wrong chain.
export async function walletFor(config: Config, chain: Chain) {
  const chainId = chain.network.id;
  try {
    await switchChain(config, { chainId });
  } catch (error) {
    throw switchError(chain, error);
  }
  const wallet = await getWalletClient(config, { chainId });
  if (wallet.chain.id !== chainId) throw new Error(switchMessage(chain));
  // The client's chain is what the app configured. The provider's own answer is what a
  // transaction would really use, and the two can differ right after a switch.
  let reported: number;
  try {
    reported = await wallet.getChainId();
  } catch (error) {
    throw new Error(`${switchMessage(chain)}. Your wallet didn't report its network.`, { cause: error });
  }
  if (reported !== chainId) throw new Error(switchMessage(chain));
  return wallet;
}

export function publicFor(config: Config, chain: Chain) {
  const client = getPublicClient(config, { chainId: chain.network.id });
  if (!client) throw new Error(`${chain.name} isn't configured in wagmi`);
  return client;
}

// The wallet sent another transaction in place of the signed one, so the signed one never ran.
export class ReplacedError extends Error {
  constructor(readonly reason: Exclude<ReplacementReason, "repriced">) {
    super(
      reason === "cancelled"
        ? "The transaction was cancelled in the wallet, so it never ran."
        : "The transaction was replaced in the wallet, so it never ran.",
    );
  }
}

// The receipt of a transaction the wallet sent. A sped-up one still runs what was signed, so
// it's followed to its new hash. A cancelled or replaced one throws ReplacedError. Past the
// timeout (viem's 180 s unless given) it throws viem's WaitForTransactionReceiptTimeoutError.
export async function waitForSent(client: PublicClient, hash: Hash, timeout?: number) {
  const replacement: { reason?: ReplacementReason } = {};
  const receipt = await client.waitForTransactionReceipt({
    hash,
    timeout,
    onReplaced: ({ reason }) => {
      replacement.reason = reason;
    },
  });
  if (replacement.reason && replacement.reason !== "repriced") throw new ReplacedError(replacement.reason);
  return receipt;
}

// A transaction still waiting in the mempool isn't in the logs yet, so a search for a landed one
// could miss it, and sending again could pay twice. `what` names what it may be.
export async function checkNothingPending(config: Config, chain: Chain, sender: Address, what: string) {
  const client = publicFor(config, chain);
  const [landed, pending] = await Promise.all([
    client.getTransactionCount({ address: sender, blockTag: "latest" }),
    client.getTransactionCount({ address: sender, blockTag: "pending" }),
  ]);
  if (pending > landed) {
    throw new Error(
      `A transaction from your wallet is still pending on ${chain.name}, and it may be ${what}. Wait for it to land, then try again.`,
    );
  }
}
