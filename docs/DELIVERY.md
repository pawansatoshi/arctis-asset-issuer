# Arctis Asset Issuer: delivery report

Independent testnet demo, not an official Circle product. Based on circlefin/arc-asset-issuer (Apache-2.0).

## Status

| Item | Status |
| --- | --- |
| GitHub repo pawansatoshi/arctis-asset-issuer | NOT CREATED. Needs your GitHub login. Local commits are ready on `main`, `origin` points at the new repo, `upstream` at circlefin. |
| Hosted Supabase | NOT DONE. Needs your Supabase account. Local Supabase works with all 11 migrations. |
| Vercel deployment | NOT DONE. Needs the GitHub repo and hosted Supabase first. The app has a server route, so it needs a normal Next.js Vercel deployment, not a static upload. |
| Wallet sign-in on the deployed domain | NOT TESTED (no deployed domain). Sign-in was tested with a script on localhost (see below). |
| CI results | The workflow exists (`.github/workflows/ci.yml`) but has not run on GitHub. Local equivalents below. |
| Browser wallet UI test (MetaMask, Brave, Android) | NOT DONE. No wallet extension in the sandbox. |

## Local results (this sandbox)

- Lint: clean. Type check: clean. Production build: succeeds (`/api/verify-transaction` is a dynamic route).
- Unit tests: 401 pass (the original 391 plus 10 new ones for the verification rules).
- Verification gate, run against local Supabase with SIWE sign-in by a throwaway wallet (`scripts/e2e-verify.ts`): 14 of 14 checks pass. Unauthenticated calls refused, another wallet cannot claim a hash, wrong chain not found, unverified hash rejected by the database, verified hash recorded, browsers cannot read or write the verification table.

## Live testnet transactions (disposable wallet 0x2cD8014c6BF6a8acF7f63626B12FC0F632399FfC, testnet only)

Round trip, Arc Testnet and Ethereum Sepolia (test passed: balances 850 on Arc and 150 on Sepolia, total supply 1000):

- Launch on Arc: https://explorer.testnet.arc.io/tx/0x2002442d953c922f16f0a83a3b103e8572f3538e15e26a5ffa176773d2e2349c
- Send the Sepolia deployment (sent on Arc): https://explorer.testnet.arc.io/tx/0x11a5f396da0229c251c944c712efc091c76ecb8a4e651f9df06610b53c60c4bf
- Deployment delivered on Sepolia (by Circle's forwarder): https://sepolia.etherscan.io/tx/0xcf15f70729bc7999393a79a5b0569a41302baabe195dc6ca34606e90f7121608
- Mint 1000 on Arc: https://explorer.testnet.arc.io/tx/0xf9948769c894f2e5ad52f172a1246727617a777752c13a6937384b8a8317f56e
- Burn 250 on Arc: https://explorer.testnet.arc.io/tx/0xf2c76258701a4f0f8947f2094e1e36e081d8c16a8b2d7c8acf71a26e2c76f8e0
- Delivery on Sepolia: https://sepolia.etherscan.io/tx/0xbab91926b9360f28fe08216e6bc6dc013cd0ad2cdbc6381dc19eb9e995fd0471
- Burn 100 on Sepolia: https://sepolia.etherscan.io/tx/0x05b2ef9c76cdd6de247f0ad91c33f51c2f4677f87a0eebc1f8584b3450b6c8cc
- Delivery on Arc: https://explorer.testnet.arc.io/tx/0xb221d3559fc8d50343c6075e40abfbecc3eb23f86eb66702598709ff5f8b4abb

These ran through the app's own setup, mint and transfer code with a local key standing in for the browser wallet and in-memory records. They prove the chain logic, not the browser UI.

Finding: on the first run, the return burn failed with ERC20InsufficientAllowance because the public Sepolia RPC answered from a node that had not seen the approval yet. The app handles this by asking the user to try again (nothing is burned). The live test now retries automatically.

## Remaining networks

Avalanche Fuji, OP Sepolia, Arbitrum Sepolia, Base Sepolia and Polygon Amoy are listed and marked experimental. They were not tested here.

## Known limits

- Hindi covers the shell, wallet dialogs, banner, footer and network page. The longer asset and transfer dialogs are English.
- Verification of a forwarded delivery checks success and a CCTP message-transmitter log, not a match to one specific burn. The route has no rate limit of its own.
- Local preview: Arc Studio reaches the app through a proxy on port 5173 (`vite.config.ts`), including Supabase under `/supabase`.

## Your steps

1. Sign in to GitHub in a terminal, then: `gh repo create pawansatoshi/arctis-asset-issuer --public --source=. --push` from `arc-asset-issuer/` (or create the empty repo and `git push -u origin main`).
2. Create a free Supabase project. Run `supabase link` then `supabase db push`. In Authentication, enable Web3 (Ethereum) and set the Site URL and redirect URLs to your Vercel domain.
3. Import the GitHub repo into Vercel (free Hobby plan). Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (public) and `SUPABASE_SECRET_KEY` (server only, never `NEXT_PUBLIC_`).
4. Open the Vercel URL, connect a wallet, sign in, launch a token.

## Android

1. Install the MetaMask app (or use the Brave app).
2. Open the Vercel URL inside MetaMask's built-in browser, or in Brave. Plain Chrome has no wallet, and the connect dialog shows "Open in MetaMask app".
3. Add Arc Testnet to MetaMask (RPC `https://rpc.testnet.arc.io`) if it is not there.
4. Tap Connect wallet, then Sign in. Signing is free.
5. Get test USDC at https://faucet.circle.com and Sepolia ETH from a Sepolia faucet.
6. Tap Create asset, follow the steps, mint, enable Ethereum Sepolia, and transfer.

## Correction (second pass)

The first version of the verification gate looked up a remote deployment's first step on the network being set up. That step is actually sent on Arc, so it would have failed for real users, and the first delivery check was not matched to its origin. Both are fixed: the first step is checked on Arc, and every delivery must carry the CCTP nonce of its own originating message. The explorer links above were also wrong in the first report and are now correct.
