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

import { useAppKit } from "@reown/appkit/react";
import { useMutation, type UseMutationResult } from "@tanstack/react-query";
import { Wallet } from "iconoir-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { shortenHex } from "@/lib/format";
import { ErrorAlert } from "./error-alert";
import { useI18n } from "./i18n";
import { fill } from "./i18n-labels";
import { useWallet } from "./wallet";

type WalletAction = { kind: "sign-in" } | { kind: "disconnect" };

type StepProps = { walletAction: UseMutationResult<void, Error, WalletAction> };

type ConnectWalletButtonProps = Omit<React.ComponentProps<typeof Button>, "onClick">;

// Opens the wallet picker (Reown AppKit: browser extensions found over EIP-6963, WalletConnect QR
// codes and mobile wallet links), then asks to sign in with the connected wallet. Reads "Sign in"
// when a wallet is connected but not signed in.
export function ConnectWalletButton(props: ConnectWalletButtonProps) {
  const { status, signIn, disconnect } = useWallet();
  const { t } = useI18n();
  const { open: openPicker } = useAppKit();
  const [open, setOpen] = useState(false);
  // Set when this button opened the picker, so a wallet that connects next goes straight to signing.
  const waitingForConnection = useRef(false);
  const walletAction = useMutation({
    mutationFn: (action: WalletAction) => (action.kind === "sign-in" ? signIn() : disconnect()),
    onSuccess: () => setOpen(false),
  });

  useEffect(() => {
    if (status === "signed-out" && waitingForConnection.current) {
      waitingForConnection.current = false;
      walletAction.reset();
      setOpen(true);
    }
    if (status === "signed-in") waitingForConnection.current = false;
    // walletAction.reset is stable enough for this one-way trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return (
    <>
      <Button
        {...props}
        disabled={status === "loading"}
        onClick={() => {
          walletAction.reset();
          if (status === "signed-out") {
            setOpen(true);
            return;
          }
          waitingForConnection.current = true;
          void openPicker({ view: "Connect" });
        }}
      >
        {status === "loading" ? <Spinner data-icon="inline-start" /> : <Wallet data-icon="inline-start" />}
        {status === "signed-out" ? t("wallet.signIn") : t("wallet.connect")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <SignInStep walletAction={walletAction} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SignInStep({ walletAction }: StepProps) {
  const { connectedAddress } = useWallet();
  const { t } = useI18n();
  const { isPending, variables } = walletAction;
  const signingIn = isPending && variables.kind === "sign-in";

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("wallet.signInTitle")}</DialogTitle>
        <DialogDescription>
          {fill(t("wallet.signInBody"), { address: connectedAddress ? shortenHex(connectedAddress) : "" })}
        </DialogDescription>
      </DialogHeader>
      {walletAction.error && (
        <DialogBody>
          <ErrorAlert error={walletAction.error} />
        </DialogBody>
      )}
      <DialogFooter>
        <Button
          variant="outline"
          disabled={isPending}
          onClick={() => walletAction.mutate({ kind: "disconnect" })}
        >
          {t("wallet.disconnect")}
        </Button>
        <Button disabled={isPending} onClick={() => walletAction.mutate({ kind: "sign-in" })}>
          {signingIn && <Spinner data-icon="inline-start" />}
          {signingIn ? t("wallet.checking") : t("wallet.signIn")}
        </Button>
      </DialogFooter>
    </>
  );
}
