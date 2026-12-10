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

// The wallet picker: Reown AppKit on the free tier. Only wallet connections are on. Social and
// email sign-in, Reown's embedded accounts and authentication, fiat, on-ramp, swaps, deposits,
// payments and history are off, so nothing in it needs a paid plan. Sign-in stays Sign in with
// Ethereum against Supabase (app/wallet.tsx), not Reown's.

import { createAppKit } from "@reown/appkit/react";
import { APP_NETWORKS, WALLETCONNECT_PROJECT_ID, wagmiAdapter } from "./wagmi";
import { ARC_TESTNET } from "./chains";

export const PRODUCTION_URL = "https://arctis-asset-issuer.vercel.app";

// Wallet IDs in WalletConnect's registry, checked against it with this app's project ID: MetaMask,
// Trust Wallet, Rabby, Rainbow and Coinbase's wallet (listed as Base). Browser extensions that
// announce themselves (EIP-6963) show up on their own, so these are the mobile and QR options.
export const FEATURED_WALLET_IDS = [
  "c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96",
  "4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0",
  "18388be9ac2d02726dbac9777c96efaac06d744b2f6d580fccdd4127a6d01fd1",
  "1ae92b26df02f0abca6304df07debccd18262fdf5fe82daa81593582dac9a369",
  "fd20dc426fb37566d803205b19bbc1d4096b248ac04548e3cfb6b3a38bd033aa",
];

let created = false;

// Called once, in the browser or during the server render, from the app's providers.
export function initAppKit() {
  if (created) return;
  created = true;
  // Wallets check the page's origin against the metadata, so a preview or local run reports its own.
  const url = typeof window === "undefined" ? PRODUCTION_URL : window.location.origin;
  createAppKit({
    adapters: [wagmiAdapter],
    projectId: WALLETCONNECT_PROJECT_ID || "missing-project-id",
    networks: APP_NETWORKS,
    defaultNetwork: ARC_TESTNET.network,
    allowUnsupportedChain: false,
    metadata: {
      name: "Arctis Asset Issuer",
      description: "Independent testnet demo on Arc and Circle CCTP. Not an official Circle product.",
      url,
      icons: [`${url}/arctis-logo.svg`],
    },
    featuredWalletIds: FEATURED_WALLET_IDS,
    features: {
      email: false,
      socials: false,
      emailShowWallets: false,
      onramp: false,
      swaps: false,
      send: false,
      receive: false,
      pay: false,
      history: false,
      analytics: false,
      smartSessions: false,
      reownAuthentication: false,
      legalCheckbox: false,
      allWallets: true,
      connectMethodsOrder: ["wallet"],
    },
    themeMode: "dark",
    themeVariables: {
      "--w3m-accent": "#0d7a8a",
      "--w3m-font-family": "var(--font-sans), system-ui, sans-serif",
      "--w3m-z-index": 100,
    },
  });
}
