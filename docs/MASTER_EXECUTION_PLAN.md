# Arctis Asset Issuer — Final Execution Order (v2)
 
Act as a principal blockchain engineer, senior Web3 full-stack developer, wallet integration specialist, UI/UX architect, DevOps engineer and security auditor. The owner approves the entire previously discussed master plan, including the initial-mint wizard requirements in this document. Start implementation, not another planning round. Continue the existing workspace and latest repository state; do not restart or discard completed work. Reconcile the current branch with main safely (no force-push or loss of uncommitted work), and treat this document as the consolidated execution specification.

## 1. Existing infrastructure — already configured by owner

- Project: Arctis Asset Issuer; owner: Pawansatoshi.
- GitHub: https://github.com/pawansatoshi/arctis-asset-issuer
- Production: https://arctis-asset-issuer.vercel.app
- Upstream: https://github.com/circlefin/arc-asset-issuer
- Supabase project ref: zugqadfdtkspcoclyjiw
- Supabase URL: https://zugqadfdtkspcoclyjiw.supabase.co
- Hosting: Vercel Hobby; database: Supabase Free.
- Dedicated Reown Project ID: 1aa3ce948a17b0ee4d6d570bb17f3495
- Production domain allowlisted in Reown.
- GitHub is connected to the existing Vercel project.
- Vercel Production Config variable saved: NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=1aa3ce948a17b0ee4d6d570bb17f3495
- Existing Supabase variables already configured. Preserve them.
- Use existing Git integration; verify actual production deployment. No duplicate projects or unnecessary deployment tokens. The Reown ID is public configuration, not a private secret. If previews need configuration, authorize only explicitly approved origins; never remove other projects' domains.

## 2. Preserve completed work

Preserve the latest launch fixes: stage-specific diagnostics, switch-first flow before saving, copying uploaded logos into memory immediately, sanitized errors, 416 passing unit tests as the last reported baseline (verify current count), prior authentication and production security checks, all 12 existing migrations, CCTP delivery binding, persistent API rate limits, RLS and issuer authorization, Apache-2.0 LICENSE, NOTICE and upstream attribution. Do not regress existing behavior. Preserve all additional changes already made since the baseline.

## 3. Diagnose and fix token launch

Original Android Brave failure: "That didn't work. Couldn't reach the server. Check your connection and try again." Wallet remained on Ethereum Sepolia. Previous investigation indicates a possible Android file-handle or Supabase fetch failure before setup; this is a hypothesis, not a confirmed root cause.

- Trace app/create-asset.tsx, app/asset-store.tsx, app/connect-wallet.tsx, app/wallet.tsx, app/providers.tsx, lib/wagmi.ts, lib/chains.ts, lib/stored.ts, lib/supabase.ts, lib/format.ts and lib/cctp/wallet.ts.
- Check RPC, image upload, storage bucket and policies, Supabase database inserts, authentication/session, CORS, RLS, environment configuration and production logs where authorized.
- Preserve switch-first launch and verify the provider chain before saving or signing. Validate image size, format and accessibility; preserve draft and image on failure, including mobile wallet handoff where feasible.
- Add sanitized stage-specific diagnostics and actionable errors for switch, upload, save, RPC, deployment, mint and transfer stages; never log secrets.
- Check previous failed attempts for pending assets, uploaded images and on-chain transactions; reconcile and safely resume before creating duplicates. Never delete legitimate user assets; seek explicit approval before destructive cleanup of existing user data. Do not weaken policies to resolve errors.
- Establish actual root cause if evidence permits; otherwise report precise remaining evidence and manual test instructions. Do not claim the fix is proven merely because a build passes.

## 4. Professional wallet integration

Use Reown AppKit with a compatible Wagmi 3 adapter, as indicated by prior compatibility investigation. Check actual package peer dependencies and installed Next.js, React, Wagmi and Viem versions. Do not force incompatible packages or downgrade merely for RainbowKit. Deliver a RainbowKit-style multi-option UI.

- Support MetaMask extension/mobile, Brave Wallet, Trust Wallet, Rabby, Coinbase Wallet, Rainbow, WalletConnect QR/deep links, and other compatible EIP-6963 injected wallets.
- Detect installed extensions automatically, avoid duplicate entries, and offer mobile WalletConnect/deep-link alternatives when no injected wallet exists.
- Support Android, iOS, Windows, macOS, Linux, Chrome, Brave, Firefox and Edge where selected wallets support them. Distinguish verified support from intended compatibility.
- Use dedicated Reown ID, correct production metadata, app name, URL and original Arctis logo; use original wallet icons and a responsive selector.
- Do not require paid simultaneous Multi Wallet. Disable social/email login, Reown embedded authentication, fiat payments, swaps, deposits, on-ramp and other unnecessary paid features.
- Preserve Supabase Web3 wallet authentication and SIWE; do not create conflicting auth sessions. Ensure wallet account changes and disconnect invalidate stale sessions and prevent cross-account data leakage.

## 5. Automatic network addition and switching

Verify current official Arc parameters before implementation:

- Arc Testnet, chain ID 5042002, RPC https://rpc.testnet.arc.io, WebSocket wss://rpc.testnet.arc.io, native gas USDC, native decimals 18, explorer https://explorer.testnet.arc.io/, faucet https://faucet.circle.com/.
- Request Arc switching on initial connection when appropriate, before token creation and before issuer minting.
- Use connector-compatible wallet_switchEthereumChain and wallet_addEthereumChain fallback when needed. Ensure WalletConnect sessions authorize necessary chains; gracefully handle rejected/unsupported requests and actual chain mismatch.
- Verify actual provider chain ID before every transaction; never bypass wallet approvals or submit on the wrong network.
- Request source chain for transfers and destination chain for manual delivery.
- Keep seven existing testnets: Arc, Ethereum Sepolia, Base Sepolia, Arbitrum Sepolia, Optimism Sepolia, Avalanche Fuji and Polygon Amoy. Mark unverified networks experimental. No mainnet.

## 6. Wallet dashboard

Provide wallet name and original icon, address/copy, current network/icon, network selector, actual native gas balance, faucet, wrong-network warning, Switch to Arc button, change wallet, disconnect, auth status and explorer link. Preserve connection/auth on refresh where appropriate. Securely handle account/network changes and prevent stale or cross-account sessions.

## 7. Token creation and OPTIONAL INITIAL MINT — mandatory feature

Support Community Token and Demo RWA Token, preserving the official CCTP contract architecture. The creation wizard must let users choose initial mint quantity BEFORE the Review screen, not force them to discover the mint section later.

### Form and review
- Token name, symbol, description with visible character counter (no silent truncation), logo upload/preview, decimals, issuer wallet, network, deployment fees and review.
- Add two explicit modes: (a) start with zero supply, mint later; (b) mint an initial quantity after launch.
- Add an editable quantity field and presets: 1,000; 100,000; 1,000,000; 10,000,000; 1,000,000,000. Presets must be disabled or clearly explained if incompatible with actual contract/amount limits. Do not assume the largest preset can be minted in one transaction.
- Validate amounts using exact integer/base-unit arithmetic (never floating point), token decimals, existing whole-token rules where applicable, uint bounds and verified on-chain mint restrictions. Distinguish CCTP rate limits from issuer mint limits and maximum supply.
- Review must show starting on-chain supply (zero before mint), intended initial mint quantity, expected supply after successful mint, recipient/issuer address, permissions, separate estimated deployment and mint fees (clearly mark unavailable estimates), network and separate wallet confirmations.
- No automatic personal-wallet deployment or minting without user confirmation.

### Execution and recovery
- Preserve separate deployment and issuer mint transactions. After deployment is confirmed and verified, automatically advance the wizard to the initial-mint step if selected; request an explicit wallet confirmation. Zero-supply mode skips minting.
- Show separate deployment and mint transaction hashes, explorer links, stage progress and verified contract address.
- Persist or otherwise securely recover the draft, intended mint and progress across reloads/wallet handoff. Bind mint intent to the issuer, asset, chain, quantity and unique operation; follow existing authorized transaction verification and idempotency model.
- If deployment succeeds but minting fails, is rejected or remains pending, clearly show the existing asset and actual current supply. Resume only the mint step; reconcile pending/finalized transactions before retrying. Never redeploy or accidentally mint twice. Do not auto-submit an additional transaction after an ambiguous result. If safe recovery is not possible, require explicit user action.
- If user chooses to mint later or cancels the mint, retain the successfully deployed asset and prominent Mint Tokens button.
- Add display of actual total supply, wallet balance, permissions, applicable limits, gas fees and verified transaction history.
- Never claim fixed maximum supply unless actually enforced on-chain. Distinguish starting supply, intended initial mint, current supply, maximum supply and transfer/mint rate limits.
- Include both asset types, mobile responsiveness and Hindi/English translations.

Owner's intended manual demo: Arctis Community (ARCTIS), 18 decimals, desired initial mint 1,000,000 ARCTIS, Arc Testnet. This is not a universal default or a fixed supply cap. Owner will personally approve transactions after fixes. Use only a disposable test wallet for authorized automated testnet tests.

## 8. Cross-chain

Preserve Circle CCTP native token architecture and Arc as issuance hub. Verify Arc deployment and mint, destination activation, Arc → Ethereum Sepolia and return, burn/mint accounting, attestation, forwarder delivery, manual recovery, pending reconciliation, duplicate prevention, network balances and multichain total supply. Show initiated/confirmed/attestation/delivery/completed stages and explorer links. Distinguish in-flight supply where appropriate. No unsupported direct transfers between destination chains or simulated results presented as genuine.

## 9. Mobile and desktop UI

Preserve Arctis branding/logo, cyan/teal palette, light/dark themes and independent testnet disclaimer. Fix mobile dialog overflow, scrolling, hidden buttons, description overflow, wallet popup layout, keyboard interference, loading, validation, navigation and responsive spacing. Complete Hindi and English translations of all screens and error states, including the initial-mint wizard and recovery. Provide an accessible beginner How to Use guide for token creation, minting and transfers on mobile and desktop. Preserve footer source, GitHub profile, upstream, CCTP and Arc documentation links.

## 10. Security and database

Use only existing Supabase project. Preserve all 12 migrations; add new ones only if needed. Verify RLS, wallet auth, issuer authorization, image storage, server-side transaction verification, burn-to-delivery binding, replay/duplicate prevention, API rate limits, input validation, secure sessions and cross-account isolation. Account A must not be able to modify or mint assets belonging to B. Keep all secrets server-side; never expose database passwords, service-role keys, deployment tokens, private keys or recovery phrases in browser, GitHub, logs or chat. Request exact minimum additional access only if genuinely required, after completing other accessible work.

## 11. GitHub and automatic Vercel deployment

Use existing repo and existing production project/domain; confirm production branch main. Implement on a suitable branch, run checks and merge validated changes via appropriate workflow, preserving concurrent changes. Verify GitHub Actions, secret scan, lint/typecheck, production build and actual Vercel automatic deployment of the updated main commit; confirm production alias serves that commit with correct Reown config and existing Supabase settings. A successful push is not proof of deployment. Diagnose failures without creating duplicates. Update README, architecture, Android/desktop guides, genuine transaction/explorer links, verified wallets/networks, security and known limitations. Request secure reauthorization only if essential.

## 12. Testing and acceptance

Preserve prior 416-test baseline and add regression tests. Run unit, integration, wallet connection and switching, Android image upload, authentication, API authorization, RLS, rate-limit, transaction verification, lint, typecheck, build, secret scan and responsive UI tests.

Test original scenario: connect while on Sepolia, create a token draft, upload logo, choose initial mint quantity, review, request switch to Arc, verify chain, save securely, deploy, verify contract, mint after separate confirmation, verify supply, enable Sepolia and complete round trip.

Also cover:
- Zero initial supply / mint later; both Community and Demo RWA modes.
- Valid/invalid quantities and preset limits; exact base-unit conversion and non-truncated input.
- Wallet rejects network switch or add; session/account changes; unsupported methods.
- Upload/storage/database/RPC failures, draft preservation and stage diagnostics.
- Deployment succeeds, initial mint rejected/fails/pends; reload and safely resume without duplicate asset or mint; transaction already confirmed; user cancels.
- Injected desktop extension discovery, WalletConnect QR/mobile deep links, wrong-chain protection.
- Hindi/English, mobile and desktop layouts; separate fee estimates and actual transaction links.
- Run genuine disposable-wallet on-chain tests when supported and authorized; never use owner wallet without approval. Distinguish automated/mocked checks from real physical Android and desktop wallet tests. Do not claim manual tests passed if not performed.

## 13. Final delivery report

Provide actual confirmed root cause or evidence still needed, fixes and limitations, wallet compatibility and network switching results, initial-mint wizard implementation and recovery results, test counts and CI, security results, commit SHA and PR/commit URL, Vercel deployment and latest commit verification, actual testnet transaction hashes and explorer links, and exact Android and desktop manual test instructions. Clearly label any blockers and incomplete work.

## Non-negotiable rules

No unnecessary planning or repeated approval requests. Start implementation immediately. Continue existing work; free-tier infrastructure and testnet only; no real funds, mainnet, paid subscriptions, duplicate projects, fake data/tests, weakened security, exposed secrets, modifications to unrelated projects or unauthorized personal-wallet transactions. Complete all accessible work end-to-end. Request intervention only for necessary account authorization, restricted credentials, wallet signatures or genuinely destructive user-data changes. Do not stop after only one issue.

**BUILD IT NOW. Implement, test, commit, deploy and verify this entire consolidated specification.**
