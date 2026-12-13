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

// Says which commit is serving, so a deployment can be checked against the commit that was
// pushed. Only public facts: the commit, the branch, and the wallet and database hosts the browser
// already talks to. No keys, and the Reown project ID is public configuration.

export const dynamic = "force-dynamic";

function hostOf(url: string | undefined) {
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
}

export function GET() {
  return Response.json(
    {
      app: "arctis-asset-issuer",
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
      branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
      environment: process.env.VERCEL_ENV ?? "local",
      walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? null,
      supabaseHost: hostOf(process.env.NEXT_PUBLIC_SUPABASE_URL),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
