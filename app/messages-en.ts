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

// English is the source of truth: Hindi must define every key, and TypeScript enforces it.
export const en = {
  "nav.assets": "My assets",
  "nav.activity": "Activity",
  "nav.networks": "Networks",
  "language.switch": "Switch language",
  "theme.toggle": "Toggle light and dark theme",
  "wallet.connect": "Connect wallet",
  "wallet.signIn": "Sign in",
  "wallet.copy": "Copy address",
  "wallet.copied": "Copied",
  "wallet.disconnect": "Disconnect",
  "wallet.chooseTitle": "Connect a wallet",
  "wallet.chooseBody": "Pick a wallet, then sign a message to prove it's yours. Signing is free and sends no transaction.",
  "wallet.noneTitle": "No browser wallet found",
  "wallet.noneBody": "On Android, open this page inside the MetaMask or Brave browser, or install a wallet and reload.",
  "wallet.openMetaMask": "Open in MetaMask app",
  "wallet.checkWallet": "Check your wallet to connect and sign.",
  "assets.title": "My assets",
  "assets.description": "Assets you launched, and how far their setup got.",
  "assets.create": "Create asset",
  "banner.title": "Independent testnet demo",
  "banner.body": "Arctis is not an official Circle product. It runs on test networks only. Tokens have no real value. Never send real funds.",
  "footer.powered": "Powered by Arc and Circle CCTP",
  "footer.disclaimer": "An independent testnet demonstration, not an official Circle product. Based on the Apache-2.0 sample circlefin/arc-asset-issuer.",
  "footer.source": "Source code",
  "footer.profile": "GitHub profile",
  "footer.upstream": "Upstream sample",
  "networks.title": "Network map",
  "networks.description": "Arc is the hub. New supply is issued on Arc, and CCTP moves it to any enabled network and back.",
  "networks.hub": "Hub",
  "networks.domain": "CCTP domain",
  "networks.gas": "Gas token",
  "networks.faucet": "Get test funds",
  "networks.explorer": "Block explorer",
  "networks.verified": "Verified onchain",
  "networks.experimental": "Experimental: not yet tested",
  "networks.hint": "Select a network",
  "fees.title": "Estimated cost",
  "fees.body": "Launching on Arc costs a small amount of USDC gas. Enabling another network also pays Circle's quoted fee in USDC, about 0.4 USDC in recent tests. The exact quote is shown before you confirm.",
} as const;

export type MessageKey = keyof typeof en;
