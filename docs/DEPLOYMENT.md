# Deploying Arctis Asset Issuer (free tier, testnet only)

Everything here uses free plans: GitHub, Supabase and Vercel Hobby. No mainnet, no real funds.

## 1. GitHub

```bash
gh auth login --web --scopes repo,workflow
cd arc-asset-issuer
gh repo create pawansatoshi/arctis-asset-issuer --public --source=. --remote=origin --push
```

The upstream remote stays as `upstream`. `LICENSE` and `NOTICE` are part of the push. Open the repository's Actions tab: the CI workflow runs on the first push.

## 2. Supabase (hosted)

1. Sign in at https://supabase.com and choose New project. Name it `arctis-asset-issuer`, pick the free plan and a region near you, and set a database password (keep it in a password manager).
2. Link and apply every migration (the original ten and the two Arctis security migrations):
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   The migrations create the tables, row level security, triggers, the `asset-images` storage bucket and its policies, and the rate limit counter.
3. Authentication, Providers: enable **Web3 Wallet** and its Ethereum option (Sign in with Ethereum).
4. Authentication, URL Configuration:
   - Site URL: `https://arctis-asset-issuer.vercel.app`
   - Redirect URLs: `https://arctis-asset-issuer.vercel.app/**`
   Wallet sign-in only accepts messages for these URLs. Add a Vercel preview URL here too if you test on one.
5. Project Settings, API Keys: copy the project URL, the publishable key and the secret key. Treat the secret key like a password: it goes only into Vercel's server environment.
6. Check in the dashboard (Table Editor) that `verified_transactions` and `api_rate_limits` show RLS enabled with no policies, and that the Storage bucket `asset-images` exists.

## 3. Vercel

1. At https://vercel.com choose Add New, Project, import `pawansatoshi/arctis-asset-issuer`. Framework: Next.js. Project name: `arctis-asset-issuer`. Plan: Hobby.
2. Environment variables (Production and Preview):
   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | your project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key |
   | `SUPABASE_SECRET_KEY` | the secret key, marked Sensitive |
   Optional: `NEXT_PUBLIC_RPC_<CHAIN>` overrides if a public RPC rate limits you.
3. Deploy. The URL is `https://arctis-asset-issuer.vercel.app` if that name is free, otherwise Vercel shows the one it assigned. Put the final URL into the Supabase URL settings in step 2.
4. Open the site, connect a wallet, sign in, and launch a test token.

## 4. Checks after deploying

- Signing in works on the deployed domain and the wallet address shows in the header.
- Launching a token records its steps: the Supabase `setup_transactions` rows each have a matching row in `verified_transactions` (visible only with the dashboard, never from the browser).
- Calling `/api/verify-transaction` without a token returns 401, and 61 anonymous calls in a minute from one address return 429.
- The browser's network tab never shows the secret key.

## Local development

`docs/DELIVERY.md` lists the local setup. `scripts/e2e-security.ts` replays the recorded round trip against any running app and Supabase (local or throwaway), and prints PASS or FAIL for each security check.

## Wallet picker configuration

Set `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` in Vercel (Production and Preview) to the Reown project ID, and allow each origin you use (the production domain, and any preview domain you want wallets to accept) in the Reown dashboard. The ID is public by design. Check what a deployment is running with `GET /api/version`, which reports the commit and the configured project ID.
