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

// Names the step of a launch that failed. A launch crosses the chain's RPC, the wallet, Supabase
// storage and the database, and "Couldn't reach the server" alone doesn't say which. The stage
// goes into the message the user sees and into a sanitized console record, never a secret.

import { describeError } from "./format";

export const LAUNCH_STAGES = [
  "read-chain",
  "switch-network",
  "upload-image",
  "save-asset",
  "refresh",
] as const;
export type LaunchStage = (typeof LAUNCH_STAGES)[number];

const STAGE_LABELS: Record<LaunchStage, string> = {
  "read-chain": "Reading Arc Testnet",
  "switch-network": "Switching your wallet to Arc Testnet",
  "upload-image": "Uploading the logo",
  "save-asset": "Saving the asset",
  refresh: "Loading your assets",
};

export class LaunchStageError extends Error {
  constructor(
    readonly stage: LaunchStage,
    cause: unknown,
  ) {
    super(`${STAGE_LABELS[stage]} failed (${stage}). ${describeError(cause)}`, { cause });
    this.name = "LaunchStageError";
  }
}

// A record that is safe to log or paste into a bug report: the stage, the error's kind, an HTTP
// status when there is one, and a short message with URLs, hex strings and long tokens removed.
export function sanitizedDiagnostic(stage: LaunchStage, cause: unknown) {
  const source = typeof cause === "object" && cause !== null ? (cause as Record<string, unknown>) : {};
  const rawMessage = cause instanceof Error ? cause.message : typeof source.message === "string" ? source.message : String(cause);
  const status = [source.status, source.statusCode].find((value) => typeof value === "number" || typeof value === "string");
  return {
    stage,
    kind: cause instanceof Error ? cause.name : typeof source.name === "string" ? source.name : typeof cause,
    status: status === undefined ? null : String(status).slice(0, 8),
    message: rawMessage
      .replace(/https?:\/\/\S+/g, "[url]")
      .replace(/0x[0-9a-fA-F]{8,}/g, "[hex]")
      .replace(/[A-Za-z0-9_-]{32,}/g, "[token]")
      .slice(0, 160),
  };
}

// Runs one step. A failure is logged in its sanitized form and rethrown tagged with its stage.
export async function atStage<Result>(stage: LaunchStage, step: () => Promise<Result>): Promise<Result> {
  try {
    return await step();
  } catch (cause) {
    if (cause instanceof LaunchStageError) throw cause;
    console.error("[arctis] launch failed", JSON.stringify(sanitizedDiagnostic(stage, cause)));
    throw new LaunchStageError(stage, cause);
  }
}
