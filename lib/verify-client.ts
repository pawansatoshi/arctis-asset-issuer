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

// Asks the server to check a transaction hash onchain before the app saves it. The database
// refuses a hash the server has not verified, so skipping this call only makes a save fail.

import type { Hash } from "viem";
import type { ChainId } from "./chains";
import { supabase } from "./supabase";
import type { VerifyKind } from "./verify";

export class VerificationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "VerificationError";
  }
}

type VerifyRequest = {
  chainId: ChainId;
  hash: Hash;
  kind: VerifyKind;
  // Mints only: the asset whose token the transaction must have called.
  assetId?: string;
  // Deliveries only: the transaction that sent the message, which the delivery must match.
  originChainId?: ChainId;
  originHash?: Hash;
};

export async function verifyTransaction(request: VerifyRequest) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new VerificationError("Sign in again to save this transaction.", 401);
  const response = await fetch("/api/verify-transaction", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(request),
  });
  if (response.ok) return;
  const body: unknown = await response.json().catch(() => null);
  const message =
    typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
      ? body.error
      : `Verification failed (${response.status}).`;
  throw new VerificationError(message, response.status);
}
