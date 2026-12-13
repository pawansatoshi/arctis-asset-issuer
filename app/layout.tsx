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

import type { Metadata, Viewport } from "next";
import { DM_Sans, Space_Grotesk, Space_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "./app-sidebar";
import { AssetStoreProvider } from "./asset-store";
import { SignInPrompt } from "./connect-wallet";
import { I18nProvider } from "./i18n";
import { SiteFooter, TestnetBanner } from "./site-footer";
import { APP_NAME, DARK_THEME } from "./constants";
import { Providers } from "./providers";
import { SiteHeader } from "./site-header";
import { UnsavedMintAlert } from "./unsaved-mint-alert";
import { WalletProvider } from "./wallet";
import "./globals.css";

const dmSans = DM_Sans({ variable: "--font-sans", subsets: ["latin"] });
const spaceGrotesk = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
});
const spaceMono = Space_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: "400",
});

// Keeps the page above the on-screen keyboard on phones, so a focused field and its buttons stay in view.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: APP_NAME,
  description:
    "An independent testnet demo: launch a community or real-world asset token on Arc, mint it, and move it across chains with CCTP. Not an official Circle product.",
  applicationName: APP_NAME,
  icons: { icon: "/arctis-logo.svg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${spaceGrotesk.variable} ${spaceMono.variable} h-full font-sans antialiased`}
      // next-themes sets the theme class on <html> before React hydrates.
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme={DARK_THEME}
          enableSystem
          disableTransitionOnChange
        >
          <I18nProvider>
          <TooltipProvider>
            <Providers>
              <WalletProvider>
                <AssetStoreProvider>
                  <SidebarProvider defaultOpen={false}>
                    <AppSidebar />
                    <SidebarInset>
                      <SiteHeader />
                      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
                        <SignInPrompt />
                        <TestnetBanner />
                        <UnsavedMintAlert />
                        {children}
                      </div>
                      <SiteFooter />
                    </SidebarInset>
                  </SidebarProvider>
                </AssetStoreProvider>
              </WalletProvider>
            </Providers>
          </TooltipProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
