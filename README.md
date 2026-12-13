# Arctis Asset Issuer

[![CI](https://github.com/pawansatoshi/arctis-asset-issuer/actions/workflows/ci.yml/badge.svg)](https://github.com/pawansatoshi/arctis-asset-issuer/actions/workflows/ci.yml)

An independent, mobile-first testnet demo for launching a token on Arc Testnet and moving it across networks with Circle CCTP. Built with [Arc Studio](https://studio.arc.io).

> **Not an official Circle product.** Arctis is a modified fork of the Apache-2.0 sample [circlefin/arc-asset-issuer](https://github.com/circlefin/arc-asset-issuer) (see [NOTICE](NOTICE) and [LICENSE](LICENSE)). It runs on test networks only. Tokens have no real value. Do not use mainnet or real funds.

Powered by Arc and Circle CCTP. Source: [pawansatoshi/arctis-asset-issuer](https://github.com/pawansatoshi/arctis-asset-issuer). Author: [@pawansatoshi](https://github.com/pawansatoshi).

## Live demo (testnet only)

- App: https://arctis-asset-issuer.vercel.app (Vercel Hobby, Next.js with server routes)
- Source: https://github.com/pawansatoshi/arctis-asset-issuer
- Backend: Supabase free tier. The 12 migrations are applied, Sign in with Ethereum is enabled, the `asset-images` bucket exists, and row level security is on for every table.
- Deployments: the Vercel project is connected to this repository, so a push to `main` deploys. `GET /api/version` on the live site reports the commit that is serving, so a deployment can be checked against the commit that was pushed.

It runs on Arc Testnet and Ethereum Sepolia only. Do not send real funds.

## What Arctis adds to the upstream sample

- Arctis branding, palette and logo, with light and dark themes.
- English and Hindi interface, including the create, mint and transfer dialogs. Error text that comes from the CCTP libraries or wallets stays in English.
- A network map page with all seven networks. Only Arc Testnet and Ethereum Sepolia are marked verified. The other five are marked experimental until tested onchain.
- A wallet picker built on Reown AppKit (free tier): browser extensions found over EIP-6963 appear on their own and once, plus MetaMask, Trust Wallet, Rabby, Rainbow and Coinbase through WalletConnect QR codes and mobile deep links. Social and email sign-in, Reown embedded accounts, on-ramp, swaps, deposits and other paid features are switched off. Sign-in stays Sign in with Ethereum against Supabase.
- A wallet panel: wallet name and icon, address, current network and a selector for the seven networks, gas balance, faucet and explorer links, a wrong-network warning with a one-press switch to Arc, sign-in status, change wallet and disconnect.
- Network handling: Arc Testnet is requested on connection, before a launch, before a mint, and each transfer or delivery asks for its own chain. The wallet is asked to switch (and to add the network when it does not know it), then asked which chain it is really on, and nothing is signed if the two differ. A declined or unsupported request stops the action with a clear message.
- An optional initial mint in the launch wizard, with exact whole-token and decimal handling, presets (1,000, 100,000, 1,000,000, 10,000,000, 1,000,000,000), and a review of starting supply (zero), the intended mint, supply after it, and the separate deployment and mint fees. Deployment and mint are two transactions with two wallet confirmations. The choice survives a reload, and only the mint is resumed. No maximum supply is set by the app or the contract, and the CCTP rate limit (1,000,000 tokens per transfer by default) is shown as a transfer limit, not a mint limit.
- A How to use guide at `/guide`, in English and Hindi, for phone and desktop. See also the [mobile guide](docs/MOBILE_GUIDE.md).
- Launch diagnostics: a failed launch names the stage that failed (reading the chain, switching network, uploading the logo, saving the asset), switches the wallet to Arc before anything is saved, and copies a picked logo into memory so a wallet-app handoff cannot invalidate it.
- Server-side verification of every recorded transaction hash, with deliveries matched to the exact burn or deployment that produced them, replay protection and persistent rate limits. See [Security model](#security-model).
- A CI workflow (`.github/workflows/ci.yml`) running a secret scan, lint, type check, unit tests and a production build.

## Architecture

```
Browser (Next.js, wagmi, viem)
  |  signs transactions with the user's wallet (never a server key)
  |  Sign in with Ethereum -> Supabase Auth session
  v
CCTP contracts on Arc Testnet and the destination network      Circle Iris (attestations)
  ^                                                                  ^
  |  getTransaction / getTransactionReceipt                          |  message and nonce for a burn
  |                                                                  |
Next.js route /api/verify-transaction  ---------------------------- +
  |  service key, server only
  v
Supabase Postgres: assets, setup_transactions, issuer_mints, transfers (RLS, triggers),
                   verified_transactions, api_rate_limits (service role only)
Supabase Storage: asset-images (public read, each wallet writes its own folder)
```

The app deploys no contracts of its own. All token logic is Circle's CrossChainTokenService and TokenManager.

## Security model

- **Records need proof.** The browser asks `/api/verify-transaction` to check a hash before saving it. The route reads the signed-in wallet from the Supabase session, never from the request body. Database triggers refuse any hash without a matching verified row for that wallet.
- **Wallet transactions** (token deploy and remote deploy on Arc, mints, burns) must be sent by the signed-in wallet to the CCTP service, or for a mint to the asset's own Arc token, and only the asset's issuer can record a mint.
- **Deliveries are matched to their origin.** For a transfer's mint, or a remote deployment's delivery on the other network, the server asks Circle's attestation service for the origin's CCTP message, then requires the delivery to have logged that message's nonce from the message transmitter, between the right two networks. The origin must already be verified for the same wallet. A forwarder's delivery of any other message is refused.
- **Replay and duplicates.** The database allows one delivery per origin transaction and one record per message nonce, and every hash column is unique.
- **Rate limits.** 60 requests a minute per client address and 30 per wallet, counted in Postgres so the limit holds across serverless instances. If the counter fails the route refuses.
- **Secrets.** The service key is read only by the server route. The browser has the publishable key. `.env*` files are gitignored, and CI scans the history with gitleaks.
- **Known limits.** `npm audit` reports advisories in transitive dependencies of Next.js, viem and Reown AppKit (zod, ws, cross-spawn and others). They have not been assessed one by one for reachability and are not fixed here. Email sign-up is still enabled on the hosted Supabase project (it was on before Arctis). Arctis only uses wallet sign-in, and email users cannot write anything because the database ties every write to a wallet address, but you may turn email sign-up off in Authentication, Providers. A holder count above 100 still breaks the supply display (upstream). Real-world asset details are demonstration data. Rate limits key on `x-forwarded-for`, which Vercel sets.

## Verified testnet run

A disposable test wallet (`0x2cD8014c6BF6a8acF7f63626B12FC0F632399FfC`, testnet only) ran a full Arc to Ethereum Sepolia round trip through the app's own launch, mint and transfer code. Final balances: 850 on Arc and 150 on Sepolia, total supply 1000.

| Step | Network | Transaction |
| --- | --- | --- |
| Launch token | Arc Testnet | [0x2002442d...](https://explorer.testnet.arc.io/tx/0x2002442d953c922f16f0a83a3b103e8572f3538e15e26a5ffa176773d2e2349c) |
| Send the Sepolia deployment | Arc Testnet | [0x11a5f396...](https://explorer.testnet.arc.io/tx/0x11a5f396da0229c251c944c712efc091c76ecb8a4e651f9df06610b53c60c4bf) |
| Deployment delivered by Circle | Ethereum Sepolia | [0xcf15f707...](https://sepolia.etherscan.io/tx/0xcf15f70729bc7999393a79a5b0569a41302baabe195dc6ca34606e90f7121608) |
| Mint 1,000 | Arc Testnet | [0xf9948769...](https://explorer.testnet.arc.io/tx/0xf9948769c894f2e5ad52f172a1246727617a777752c13a6937384b8a8317f56e) |
| Burn 250 | Arc Testnet | [0xf2c76258...](https://explorer.testnet.arc.io/tx/0xf2c76258701a4f0f8947f2094e1e36e081d8c16a8b2d7c8acf71a26e2c76f8e0) |
| Mint 250 (delivery) | Ethereum Sepolia | [0xbab91926...](https://sepolia.etherscan.io/tx/0xbab91926b9360f28fe08216e6bc6dc013cd0ad2cdbc6381dc19eb9e995fd0471) |
| Burn 100 | Ethereum Sepolia | [0x05b2ef9c...](https://sepolia.etherscan.io/tx/0x05b2ef9c76cdd6de247f0ad91c33f51c2f4677f87a0eebc1f8584b3450b6c8cc) |
| Mint 100 (delivery) | Arc Testnet | [0xb221d355...](https://explorer.testnet.arc.io/tx/0xb221d3559fc8d50343c6075e40abfbecc3eb23f86eb66702598709ff5f8b4abb) |

These ran with a local key in place of a browser wallet and in-memory records. They prove the chain logic, not the browser UI.

## Wallet compatibility

What has been checked, and what has not.

| Wallet or path | Status |
| --- | --- |
| Browser extension announcing itself over EIP-6963 (a scripted test wallet in headless Chromium on a 412 px phone viewport) | Verified by automated test: found once, connect, add and switch to Arc, sign in, deploy, mint |
| MetaMask, Trust Wallet, Rabby, Rainbow, Coinbase through the Reown picker | Listed from Reown's registry with this project's ID. The connection itself is not yet tested with the real apps |
| Android with Brave or MetaMask | Not yet tested on a physical device. Manual steps are in the [mobile guide](docs/MOBILE_GUIDE.md) |
| iOS, Windows, macOS, Linux, Firefox, Edge | Intended to work wherever the wallet app or extension does. Not tested here |

Arc Testnet and Ethereum Sepolia are verified onchain. Avalanche Fuji, OP Sepolia, Arbitrum Sepolia, Base Sepolia and Polygon Amoy stay marked experimental until a real deployment and transfer succeeds on each.

## Test results

- Unit tests: 432 pass (the 391 from upstream plus regression tests for verification, delivery matching, rate limiting, launch stages, network switching and initial mint amounts). Lint, type check and the production build pass.
- `scripts/e2e-browser.ts` drives the production build in headless Chromium on a phone-sized screen with a scripted wallet backed by a throwaway key, against local Supabase and Arc Testnet. 31 checks pass: a single wallet entry in the picker, adding then switching to Arc with the right parameters, the wallet panel, a wrong-network warning and one-press fix, a declined switch that sends nothing, a launch from Sepolia that deploys once on Arc, a separately confirmed mint, and a reload between deploy and mint that sends nothing and resumes exactly one mint. It is not a physical Android or desktop wallet.
- `scripts/e2e-security.ts` replays the run above against the verification route and the database: 43 checks covering sign-in, wrong-wallet and wrong-chain attempts, mismatched deliveries, replay, RLS and rate limits. All 43 pass on local Supabase and, run against the deployed site (https://arctis-asset-issuer.vercel.app with the hosted Supabase project, signing in with a throwaway wallet on the deployed domain), all 43 pass again. Its test rows were deleted afterwards. The deployed bundle was also scanned: neither the Supabase secret key nor the service role key appears in any client script.
- On Vercel the host sets `x-forwarded-for` itself, so a caller cannot dodge the rate limit by changing that header.
- Live testnet: `npm run test:testnet` (needs a funded throwaway `DEV_PRIVATE_KEY`).

## Deployment

Free tier only: Supabase (database, auth, storage), Vercel Hobby (Next.js with server routes) and GitHub Actions. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Environment variables used by the code:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Supabase publishable key |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Public | Reown project ID for the wallet picker. A public identifier, protected by the project's allowed domains. Dedicated to this app: `1aa3ce948a17b0ee4d6d570bb17f3495` |
| `SUPABASE_SECRET_KEY` | Server only | Used by the verification route. Never prefix with `NEXT_PUBLIC_` |
| `SUPABASE_URL` | Server, optional | Absolute URL when the public one is a relative proxy path |
| `NEXT_PUBLIC_RPC_<CHAIN>` | Public, optional | RPC overrides |

---

# Upstream README (circlefin/arc-asset-issuer)


Launch and manage a token on Arc Testnet, then transfer it to other test networks with [CCTP for non-USDC assets](https://developers.circle.com/cctp/expanded-assets). Tokens use CCTP's [native token deployment](https://developers.circle.com/cctp/expanded-assets/quickstarts/deploy-native-crosschain-token): the issuer pays in USDC on Arc to launch the token and to deploy it on other networks. This [Next.js](https://nextjs.org/docs) sample uses [Supabase](https://supabase.com/docs) and a browser wallet to demonstrate token deployment, minting, and cross-chain transfers. Choose a community token or a real-world asset demo token.

<a href="https://studio.arc.io/app?prompt=Clone%20the%20GitHub%20repo%20https%3A%2F%2Fgithub.com%2Fcirclefin%2Farc-asset-issuer%20and%20help%20me%20run%20it%20locally%2C%20then%20walk%20me%20through%20how%20it%20works.">
  <img src="public/try-it-on-arc-studio.png" alt="Try it on Arc Studio" width="183" height="38">
</a>

![The My assets page, with community tokens and real-world assets](public/screenshot.png)

## Table of Contents

- [Features](#features)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [How It Works](#how-it-works)
- [Networks](#networks)
- [Environment Variables](#environment-variables)
- [User Accounts](#user-accounts)
- [Available Scripts](#available-scripts)
- [Testing](#testing)
- [Security & Usage Model](#security--usage-model)
- [Known Testnet Limitations](#known-testnet-limitations)
- [Legal](#legal)

## Features

- **Launch an asset** — Set its name, symbol, decimals, and image. Real-world asset demos also include issuer details and a supporting-document link.
- **Mint tokens** — The issuer creates new supply on Arc Testnet.
- **Enable networks** — Deploy the token on a destination network from Arc, paid in USDC. Circle delivers the deployment.
- **Transfer tokens** — Send between Arc and an enabled network, with progress tracking and a retry option for failed delivery.
- **Track activity** — View assets, balances, setup progress, mints, and transfers. Interrupted setup can be resumed.

## Prerequisites

- **Node.js v22+** — Install via [nvm](https://github.com/nvm-sh/nvm) (`nvm use` will read the `.nvmrc` file)
- **Docker Desktop** — required to run Supabase locally. [Install Docker Desktop](https://www.docker.com/products/docker-desktop/)
- **A browser wallet** — such as [MetaMask](https://metamask.io/), funded with testnet USDC from the [Circle faucet](https://faucet.circle.com)
  - To send tokens from another network, also that network's gas token (see [Networks](#networks)). Enabling a network needs it only if Circle can't deliver the deployment and you deliver it yourself
  - If your wallet already has Arc Testnet with the old `rpc.testnet.arc.network` RPC, change it to `https://rpc.testnet.arc.io`. Arc moved to `arc.io` and the old address no longer resolves

## Getting Started

1. Clone the repository and install dependencies:

   ```bash
   git clone git@github.com:circlefin/arc-asset-issuer.git
   cd arc-asset-issuer
   npm install
   ```

2. Start the local Supabase instance (requires Docker Desktop running):

   ```bash
   npm run db:start
   ```

   On first start, Supabase creates the local database and applies the migrations in `supabase/migrations`. The output shows the Supabase URL and API keys needed in the next step. Run `npm run db:status` to see them again.

3. Set up environment variables:

   ```bash
   cp .env.example .env.local
   ```

   Fill in the three Supabase values from the previous step. See [Environment Variables](#environment-variables) for the remaining settings.

4. Start the development server:

   ```bash
   npm run dev
   ```

   The app will be available at `http://localhost:3000`. Open it at `localhost`, not `127.0.0.1`: wallet sign-in only accepts the URLs allowed in `supabase/config.toml`.

## How It Works

1. Connect a browser wallet and sign a message to sign in through Supabase.
2. Review the token settings and launch the asset on Arc Testnet. One transaction calls `deployCrossChainToken` on CCTP's `CrossChainTokenService`, which deploys the token and its TokenManager with the transfer rate limit already set.
3. Mint tokens as the issuer. To transfer them across chains, enable a destination network first. One transaction on Arc calls `deployRemoteCrossChainToken` and pays Circle's quoted fee in USDC. When the quote includes forwarding, Circle delivers the deployment. If the quote requires manual delivery, the app shows the destination gas requirement before you submit the Arc transaction. If forwarding fails after submission, you can deliver the deployment from your wallet using the destination gas token.
4. Transfer tokens with CCTP: tokens are burned on the source chain and minted on the destination. Transfers use standard finality, with forwarding where supported and manual completion for recovery.

Only the issuer mints new supply, and only on Arc. On every other network, the token has no owner and no minter except its TokenManager, so tokens there only appear when CCTP mints what was burned elsewhere. The issuer owns and operates every TokenManager, so it can change the rate limits.

The app uses [wagmi](https://wagmi.sh/) and [viem](https://viem.sh/) to call CCTP contracts and APIs directly. It deploys no contracts of its own. Supabase stores asset metadata, including real-world asset details, and progress; images are stored in Supabase Storage.

## Networks

New supply is issued on Arc Testnet. Transfers go between Arc and an enabled network; direct transfers between two destination networks are unsupported. Fund your wallet with a network's gas token before sending tokens from it.

| Network | Chain ID in the app | CCTP domain | Gas token | Faucet |
| --- | --- | --- | --- | --- |
| Arc Testnet (hub) | `arc-testnet` | 26 | USDC | [Circle faucet](https://faucet.circle.com) |
| Ethereum Sepolia | `ethereum-sepolia` | 0 | ETH | [Google Cloud faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) |
| Avalanche Fuji | `avalanche-fuji` | 1 | AVAX | [Core faucet](https://core.app/tools/testnet-faucet/?subnet=c&token=c) |
| OP Sepolia | `op-sepolia` | 2 | ETH | [Superchain faucet](https://console.optimism.io/faucet) |
| Arbitrum Sepolia | `arbitrum-sepolia` | 3 | ETH | [Alchemy faucet](https://www.alchemy.com/faucets/arbitrum-sepolia) |
| Base Sepolia | `base-sepolia` | 6 | ETH | [Base faucets](https://docs.base.org/base-chain/tools/network-faucets) |
| Polygon PoS Amoy | `polygon-amoy` | 7 | POL | [Polygon faucet](https://faucet.polygon.technology) |

Native deployment has been tested on Arc and Ethereum Sepolia. The other five networks, including Base Sepolia, are marked "Not yet tested" in the app. See [lib/chains.ts](lib/chains.ts).

Public RPCs are configured by default. If requests are rate limited, set an optional RPC override below. Recovery searches read recent events, so older transfers may need an RPC with more history.

## Environment Variables

Only the three Supabase values are required to run the app. RPC overrides and test keys are optional. Copy [.env.example](.env.example) to `.env.local`:

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=

# Optional public RPC overrides, one per chain. Unset, each chain uses its default RPC. Not secret.
NEXT_PUBLIC_RPC_ARC_TESTNET=
NEXT_PUBLIC_RPC_ETHEREUM_SEPOLIA=
NEXT_PUBLIC_RPC_AVALANCHE_FUJI=
NEXT_PUBLIC_RPC_OP_SEPOLIA=
NEXT_PUBLIC_RPC_ARBITRUM_SEPOLIA=
NEXT_PUBLIC_RPC_BASE_SEPOLIA=
NEXT_PUBLIC_RPC_POLYGON_AMOY=

# Testnet tests only (npm run test:testnet). A throwaway key funded with Arc Testnet USDC, and with
# each destination's gas token for the transfer tests. Never used by the app.
DEV_PRIVATE_KEY=
# Comma-separated chain IDs the transfer tests go to and back from. Defaults to ethereum-sepolia.
TESTNET_DESTINATIONS=
```

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Local Supabase API URL (from `npm run db:status`). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Local Supabase publishable key (from `npm run db:status`). |
| `SUPABASE_SECRET_KEY` | Server-side | Supabase secret key, used only by the verification route. Never expose it to the browser or commit it. |
| `SUPABASE_URL` | Server-side, optional | Absolute Supabase URL for the server when `NEXT_PUBLIC_SUPABASE_URL` is relative. |
| `NEXT_PUBLIC_RPC_<CHAIN>` | Public, optional | RPC URL that replaces a chain's default one: `NEXT_PUBLIC_RPC_ARC_TESTNET`, `_ETHEREUM_SEPOLIA`, `_AVALANCHE_FUJI`, `_OP_SEPOLIA`, `_ARBITRUM_SEPOLIA`, `_BASE_SEPOLIA` or `_POLYGON_AMOY`. Leave unset to use the default. An override must support the event query windows in [lib/chains.ts](lib/chains.ts): 10,000 blocks on Arc, 200 on Base, 100 on Avalanche and Polygon, and 1,000 on the other networks. Browsers send requests to it, so don't put an API key you need to keep private in the URL. |
| `DEV_PRIVATE_KEY` | Tests only | Private key of a throwaway wallet funded with [Arc Testnet USDC](https://faucet.circle.com), used by `npm run test:testnet` to launch real tokens. The transfer tests also need each destination's gas token. Never read by the app. |
| `TESTNET_DESTINATIONS` | Tests only, optional | Comma-separated chain IDs from [Networks](#networks) that the transfer tests send to and back from, such as `ethereum-sepolia,base-sepolia`. Defaults to `ethereum-sepolia`. |

## User Accounts

There's no sign-up. Connect a browser wallet and sign a message to prove it's yours. Signing is free and sends no transaction. The wallet that launches an asset is its issuer, and only the issuer can mint it. Any wallet that holds the token can transfer it across chains.

## Available Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Create a production build
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint
- `npm test` — Run the unit tests with Vitest
- `npm run test:testnet` — Run live testnet tests (see [Testing](#testing))
- `npm run db:start` — Start local Supabase (applies migrations on first start)
- `npm run db:stop` — Stop the local Supabase instance
- `npm run db:status` — Show local Supabase URLs and API keys
- `npm run db:reset` — Delete local database data and re-run all migrations
- `npm run db:migration <name>` — Create a new migration file in `supabase/migrations`
- `npm run db:types` — Regenerate `lib/database.types.ts` from the local database after a migration
- `npm run supabase -- <command>` — Run any other Supabase CLI command

## Testing

Run `npm test` for the Vitest unit tests.

`npm run test:testnet` deploys, mints, and transfers tokens on real test networks. Set `DEV_PRIVATE_KEY` to a throwaway wallet funded with Arc Testnet USDC and each destination's gas token. Each deployment to another network costs about 0.4 USDC on Arc. To run only the setup tests for Ethereum Sepolia:

```bash
npm run test:testnet -- lib/cctp/setup.testnet.ts -t "Ethereum Sepolia"
```

`TESTNET_DESTINATIONS` defaults to `ethereum-sepolia`. To validate the native deployment and transfers on Base Sepolia, set `TESTNET_DESTINATIONS=base-sepolia` when running the transfer tests below.

The transfer tests mint 1,000 tokens, send 250 to each destination and 100 back, and check the supply. They also cover recovery of a burn that was not saved. Ethereum Sepolia finality can take 15–20 minutes. To run only the transfer tests:

```bash
npm run test:testnet -- lib/cctp/transfer.testnet.ts
```

## Security & Usage Model

This sample application:

- Assumes testnet usage only
- Handles secrets via environment variables
- Is not intended for production use without modification

See [SECURITY.md](SECURITY.md) for vulnerability reporting guidelines. Please report issues privately via Circle's bug bounty program.

## Known Testnet Limitations

- **Transfer records are verified onchain (Arctis change).** The server checks every hash before the database records it, so a wallet cannot save a hash it did not send or claim another wallet's. Two limits remain: a forwarded delivery (sent by Circle's forwarder, not the wallet) is checked only for success and a CCTP message-transmitter log, not matched to a specific burn, and the verification route has no rate limit of its own. More than 100 recorded holders still causes the asset page's supply and balances to show an error.
- **Supply in transit comes from saved transfers.** The asset page's supply is read from the chains, so it leaves out tokens burned on one network and not yet minted on the other. It shows those separately, counted from transfers saved in this app. A transfer made outside the app isn't counted there, and because records aren't verified, an inaccurate record can change that figure, but not the supply.
- **Five destination networks are untested for native deployment.** See [Networks](#networks).
- **Assets from earlier versions are deleted.** Earlier versions deployed their own token contract. The migration `20261120120000_native_token_deployment.sql` deletes those assets, with their mints and transfers, since the app can no longer manage them.
- **Real-world asset information is demonstration data.** Issuer details and documents do not verify real asset backing.

## Legal

Sample apps provided for demonstration and educational purposes only, intended for Arc testnet use only, and not production-ready. See [Arc.io](https://arc.io) for more.
