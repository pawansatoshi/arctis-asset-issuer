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

import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { getAddress, isAddressEqual, type Address } from "viem";
import { createSiweMessage, generateSiweNonce } from "viem/siwe";
import { useConnection, useDisconnect, useSignMessage, useSwitchChain } from "wagmi";
import { ARC_TESTNET } from "@/lib/chains";
import { supabase } from "@/lib/supabase";
import { APP_NAME } from "./constants";

const SIGN_IN_STATEMENT = `Sign in to ${APP_NAME} to save your assets and their progress.`;
const SIWE_VERSION = "1";
// How long a session outlives a wallet that is not connected, covering the reconnect on page load.
const WALLET_GONE_GRACE_MS = 4_000;
// How Supabase names a wallet sign-in, followed by the address.
const WALLET_IDENTITY_PREFIX = "web3:ethereum:";

type WalletStatus =
  // Reconnecting the wallet or reading the saved session.
  | "loading"
  | "disconnected"
  // Connected, but not signed in as this wallet.
  | "signed-out"
  | "signed-in";

type WalletContextValue = {
  status: WalletStatus;
  // Only set once signed in, since saving anything needs the session.
  address: Address | null;
  // The wallet's current account, signed in or not.
  connectedAddress: Address | null;
  signIn: () => Promise<void>;
  disconnect: () => Promise<void>;
  // The sign-in dialog is shared, so it opens the same way from the header, a page or the wallet
  // panel, and still opens after the button that started the connection has been replaced.
  signInPromptOpen: boolean;
  setSignInPromptOpen: (open: boolean) => void;
  // Called when the wallet picker is opened: the dialog opens once a wallet has connected.
  expectConnection: () => void;
};

const WalletContext = createContext<WalletContextValue | null>(null);

function sessionWallet(session: Session | null): Address | null {
  const identity = session?.user.identities?.find((entry) =>
    entry.id.startsWith(WALLET_IDENTITY_PREFIX),
  );
  return identity ? getAddress(identity.id.slice(WALLET_IDENTITY_PREFIX.length)) : null;
}

// Undefined until Supabase has read the saved session.
function useSession() {
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) =>
      setSession(nextSession),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

// A browser wallet, signed in to Supabase with Sign in with Ethereum so the database knows who writes.
export function WalletProvider({ children }: { children: React.ReactNode }) {
  const connection = useConnection();
  const session = useSession();
  const { mutateAsync: switchNetwork } = useSwitchChain();
  const { mutateAsync: disconnectWallet } = useDisconnect();
  const { mutateAsync: signMessage } = useSignMessage();
  const signedInAs = session === undefined ? null : sessionWallet(session);

  function statusOf(): WalletStatus {
    if (session === undefined) return "loading";
    if (connection.status === "connecting" || connection.status === "reconnecting") {
      return "loading";
    }
    if (connection.status === "disconnected") return "disconnected";
    return signedInAs && isAddressEqual(signedInAs, connection.address)
      ? "signed-in"
      : "signed-out";
  }

  async function signInAs(address: Address, chainId: number) {
    if (signedInAs && isAddressEqual(signedInAs, address)) return;
    const message = createSiweMessage({
      address,
      chainId,
      domain: window.location.host,
      // Supabase only accepts messages for its allowed redirect URLs.
      uri: `${window.location.origin}/`,
      nonce: generateSiweNonce(),
      version: SIWE_VERSION,
      statement: SIGN_IN_STATEMENT,
      issuedAt: new Date(),
    });
    const signature = await signMessage({ account: address, message });
    const { error } = await supabase.auth.signInWithWeb3({ chain: "ethereum", message, signature });
    if (error) throw error;
  }

  // A Supabase session belongs to one wallet. When another account is chosen in the wallet, or the
  // wallet is disconnected, the old session is ended, so the new account never inherits it. On a
  // page load the wallet takes a moment to reconnect, so a missing wallet only counts after it
  // has stayed gone for a few seconds, which keeps a refresh signed in.
  const latestStatus = useRef(connection.status);
  useEffect(() => {
    latestStatus.current = connection.status;
  }, [connection.status]);
  useEffect(() => {
    if (!signedInAs) return;
    if (connection.status === "connected" && !isAddressEqual(signedInAs, connection.address)) {
      void supabase.auth.signOut({ scope: "local" });
      return;
    }
    if (connection.status !== "disconnected") return;
    const timer = setTimeout(() => {
      if (latestStatus.current === "disconnected") void supabase.auth.signOut({ scope: "local" });
    }, WALLET_GONE_GRACE_MS);
    return () => clearTimeout(timer);
  }, [signedInAs, connection.status, connection.address]);

  // Arc is where assets are launched and minted, so a wallet that connects somewhere else is asked
  // to move there once per connection. A refusal is fine: the wallet panel keeps showing the
  // wrong-network warning, and every transaction asks again before it signs.
  const askedFor = useRef<string | null>(null);
  useEffect(() => {
    // Only a real disconnect starts a new connection. A wallet that is reconnecting, or briefly
    // reports another status while the network changes, must not be asked for Arc a second time,
    // or it would undo a network the person just chose.
    if (connection.status === "disconnected") askedFor.current = null;
    if (connection.status !== "connected") return;
    const key = `${connection.connector.uid}:${connection.address}`;
    // The first look at a connection settles it, whichever network it is on. A wallet that is
    // already on Arc is never asked again, so a network the person picks later is left alone.
    if (askedFor.current === key) return;
    askedFor.current = key;
    if (connection.chainId === ARC_TESTNET.network.id) return;
    void switchNetwork({ chainId: ARC_TESTNET.network.id }).catch(() => undefined);
    // switchNetwork changes identity every render and must not retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection.status, connection.address, connection.chainId]);

  const status = statusOf();
  // Asked for by a click on a sign-in button, or by opening the wallet picker. The dialog is only
  // ever up while a wallet is connected and not yet signed in, so nothing needs resetting when
  // the wallet disconnects or sign-in succeeds.
  const [promptWanted, setPromptWanted] = useState(false);
  const signInPromptOpen = promptWanted && status === "signed-out";

  const value: WalletContextValue = {
    status,
    signInPromptOpen,
    setSignInPromptOpen: setPromptWanted,
    expectConnection: () => setPromptWanted(true),
    address: status === "signed-in" ? (connection.address ?? null) : null,
    connectedAddress: connection.address ?? null,
    signIn: async () => {
      if (connection.status !== "connected") throw new Error("Connect a wallet first.");
      await signInAs(connection.address, connection.chainId);
      setPromptWanted(false);
    },
    disconnect: async () => {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      await disconnectWallet();
    },
  };

  return <WalletContext value={value}>{children}</WalletContext>;
}

export function useWallet() {
  const wallet = useContext(WalletContext);
  if (!wallet) throw new Error("useWallet must be used inside WalletProvider");
  return wallet;
}
