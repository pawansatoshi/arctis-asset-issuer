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

// Request limits for the server routes. The counters live in Postgres (public.hit_rate_limit), so
// they hold across serverless instances and restarts. Server only: it needs the service key.

export const WINDOW_SECONDS = 60;
// Per client address, counted before anything else runs, so anonymous floods are cut first.
export const IP_LIMIT_PER_WINDOW = 60;
// Per signed-in wallet. A launch, mint or transfer needs a handful of checks, so this is generous.
export const WALLET_LIMIT_PER_WINDOW = 30;

type LimitCaller = {
  rpc: (
    name: "hit_rate_limit",
    args: { p_bucket: string; p_limit: number; p_window_seconds: number },
  ) => PromiseLike<{ data: boolean | null; error: { message: string } | null }>;
};

// The caller's address as the host reports it. Vercel sets x-forwarded-for, with the real client
// first. Anything else falls into one shared "unknown" bucket, which fails safe: it is limited
// together, never skipped.
export function clientAddress(headers: Pick<Headers, "get">) {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const real = headers.get("x-real-ip")?.trim();
  const address = forwarded || real || "unknown";
  // Keeps a hostile header from making a huge or odd key.
  return address.slice(0, 64).replace(/[^0-9a-zA-Z.:_-]/g, "_");
}

// True while the key is within its limit. A failed counter counts as over the limit: with no way
// to count, the route refuses instead of running unlimited.
export async function withinLimit(
  client: LimitCaller,
  bucket: string,
  limit: number,
  windowSeconds = WINDOW_SECONDS,
) {
  const { data, error } = await client.rpc("hit_rate_limit", {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) return false;
  return data === true;
}
