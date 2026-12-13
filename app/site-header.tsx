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

"use client";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { ConnectWalletButton } from "./connect-wallet";
import { LanguageToggle } from "./i18n";
import { ThemeToggle } from "./site-footer";
import { useWallet } from "./wallet";
import { WalletPanel } from "./wallet-panel";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background px-4">
      <SidebarTrigger />
      <div className="ml-auto flex items-center gap-1">
        <LanguageToggle />
        <ThemeToggle />
        <WalletButton />
      </div>
    </header>
  );
}

function WalletButton() {
  const { connectedAddress } = useWallet();
  // A connected wallet gets its panel. Otherwise the button opens the wallet picker.
  return connectedAddress ? <WalletPanel /> : <ConnectWalletButton />;
}
