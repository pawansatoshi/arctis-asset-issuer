<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Arctis notes
- Branding lives in `app/constants.ts`, `app/globals.css`, `public/arctis-logo.svg`; strings in `app/messages-en.ts` and `app/messages-hi.ts` (Hindi must define every key).
- Hashes are recorded only after `/api/verify-transaction` (rules in `lib/verify.ts`) writes `verified_transactions`; triggers in `supabase/migrations/20261210120000_verified_transactions.sql` enforce it.
- Upstream: https://github.com/circlefin/arc-asset-issuer (Apache-2.0). Keep LICENSE, NOTICE and file headers.
