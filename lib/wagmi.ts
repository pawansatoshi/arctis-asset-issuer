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

import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { http } from "wagmi";
import { ARC_TESTNET, CHAINS, DESTINATION_CHAINS } from "./chains";

// Dedicated Reown project for this app. A Reown project ID is public configuration, shipped to the
// browser by design, and the project's allowed domains are what protect it.
export const WALLETCONNECT_PROJECT_ID = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";

// Arc first, so a WalletConnect session asks for it first. Every network the app can use is
// listed, so the session authorizes each of them and a later switch needs no new pairing.
export const APP_NETWORKS = [ARC_TESTNET.network, ...DESTINATION_CHAINS.map((chain) => chain.network)] as [
  typeof ARC_TESTNET.network,
  ...(typeof ARC_TESTNET.network)[],
];

// Reown's adapter builds the wagmi config: browser wallets announce themselves over EIP-6963, and
// WalletConnect covers mobile wallets and QR codes. Pages render on the server first, where
// there's no wallet, hence ssr.
export const wagmiAdapter = new WagmiAdapter({
  projectId: WALLETCONNECT_PROJECT_ID || "missing-project-id",
  networks: APP_NETWORKS,
  transports: Object.fromEntries(CHAINS.map((chain) => [chain.network.id, http()])),
  ssr: true,
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;
