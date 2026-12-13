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
import { useMutation } from "@tanstack/react-query";
import { Wallet, WarningTriangle } from "iconoir-react";
import { useState } from "react";
import { useBalance, useConfig, useConnection } from "wagmi";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { walletFor } from "@/lib/cctp/wallet";
import { addressUrl, ARC_TESTNET, CHAINS, type Chain } from "@/lib/chains";
import { formatTokenAmount, shortenHex } from "@/lib/format";
import { CopyButton } from "./copy-button";
import { ErrorAlert } from "./error-alert";
import { useI18n } from "./i18n";
import { fill } from "./i18n-labels";
import { useWallet } from "./wallet";

// One tint per network, so the current one is recognizable at a glance. The chains have no
// artwork of their own in this app, so a coloured disc with the network's initials stands in.
const CHAIN_TINTS: Record<Chain["id"], string> = {
  "arc-testnet": "#0d7a8a",
  "ethereum-sepolia": "#627eea",
  "avalanche-fuji": "#e84142",
  "op-sepolia": "#ff0420",
  "arbitrum-sepolia": "#28a0f0",
  "base-sepolia": "#0052ff",
  "polygon-amoy": "#8247e5",
};

export function ChainDot({ chain, size = 20 }: { chain: Chain; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-mono text-[9px] font-semibold text-white"
      style={{ width: size, height: size, backgroundColor: CHAIN_TINTS[chain.id] }}
    >
      {chain.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function chainForId(chainId: number | undefined) {
  return CHAINS.find((chain) => chain.network.id === chainId) ?? null;
}

// The connected wallet at a glance, in the header, and its full panel behind it.
export function WalletPanel() {
  const { status, address, connectedAddress } = useWallet();
  const connection = useConnection();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const current = chainForId(connection.status === "connected" ? connection.chainId : undefined);
  const icon = connection.status === "connected" ? connection.connector.icon : undefined;
  const shown = address ?? connectedAddress;
  if (!shown) return null;

  return (
    <>
      <Button variant="outline" aria-label={t("panel.open")} onClick={() => setOpen(true)} className="max-w-[60vw] gap-2">
        {icon ? (
          // eslint-disable-next-line @next/next/no-img-element -- the wallet's own icon, a data URL or remote image.
          <img src={icon} alt="" className="size-5 shrink-0 rounded-sm" />
        ) : (
          <Wallet data-icon="inline-start" />
        )}
        <span className="truncate font-mono">{shortenHex(shown)}</span>
        {current ? <ChainDot chain={current} size={16} /> : <WarningTriangle className="size-4 text-warning" />}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <PanelBody status={status} onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function PanelBody({ status, onClose }: { status: ReturnType<typeof useWallet>["status"]; onClose: () => void }) {
  const { connectedAddress, disconnect, signIn } = useWallet();
  const connection = useConnection();
  const wagmiConfig = useConfig();
  const { open: openPicker } = useAppKit();
  const { t } = useI18n();
  const chainId = connection.status === "connected" ? connection.chainId : undefined;
  const current = chainForId(chainId);
  const connector = connection.status === "connected" ? connection.connector : null;
  const balance = useBalance({ address: connectedAddress ?? undefined, chainId: current?.network.id });
  // Every switch goes through walletFor, which also asks the wallet which chain it ended up on.
  const switching = useMutation({ mutationFn: (chain: Chain) => walletFor(wagmiConfig, chain) });
  const leaving = useMutation({ mutationFn: disconnect, onSuccess: onClose });
  const signing = useMutation({ mutationFn: signIn });
  if (!connectedAddress) return null;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("panel.title")}</DialogTitle>
        <DialogDescription className="flex items-center gap-2">
          {connector?.icon && (
            // eslint-disable-next-line @next/next/no-img-element -- the wallet's own icon.
            <img src={connector.icon} alt="" className="size-5 rounded-sm" />
          )}
          {connector?.name ?? t("panel.unknownWallet")}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {current?.id !== ARC_TESTNET.id && (
          <div role="alert" className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium">
              <WarningTriangle className="size-4 text-warning" />
              {t("panel.wrongNetwork")}
            </p>
            <p className="text-muted-foreground">
              {fill(t("panel.wrongNetworkBody"), { chain: current?.name ?? t("panel.unsupported") })}
            </p>
            <Button size="sm" disabled={switching.isPending} onClick={() => switching.mutate(ARC_TESTNET)}>
              {switching.isPending && <Spinner data-icon="inline-start" />}
              {switching.isPending ? t("panel.switching") : t("panel.switchArc")}
            </Button>
          </div>
        )}
        {switching.error && <ErrorAlert error={switching.error} />}

        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 text-sm">
          <dt className="text-muted-foreground">{t("panel.address")}</dt>
          <dd className="flex min-w-0 items-center justify-end gap-1">
            <span className="truncate font-mono">{shortenHex(connectedAddress)}</span>
            <CopyButton value={connectedAddress} label={t("wallet.copy")} />
          </dd>

          <dt className="text-muted-foreground">{t("panel.network")}</dt>
          <dd className="flex min-w-0 flex-col items-end gap-1">
            <label className="flex items-center gap-2">
              {current && <ChainDot chain={current} />}
              <select
                aria-label={t("panel.selectNetwork")}
                className="max-w-[12rem] rounded-md border bg-background px-2 py-1"
                value={current?.id ?? ""}
                disabled={switching.isPending}
                onChange={(event) => {
                  const next = CHAINS.find((chain) => chain.id === event.target.value);
                  if (next) switching.mutate(next);
                }}
              >
                {!current && <option value="">{t("panel.unsupported")}</option>}
                {CHAINS.map((chain) => (
                  <option key={chain.id} value={chain.id}>
                    {chain.name}
                    {chain.testedOnchain ? "" : ` (${t("panel.experimental")})`}
                  </option>
                ))}
              </select>
            </label>
            {current && (
              <Badge variant={current.testedOnchain ? "secondary" : "outline"}>
                {current.testedOnchain ? t("panel.verified") : t("panel.experimental")}
              </Badge>
            )}
          </dd>

          <dt className="text-muted-foreground">{t("panel.gas")}</dt>
          <dd className="text-right font-mono">
            {!current ? (
              t("panel.balanceUnavailable")
            ) : balance.isPending ? (
              <Spinner />
            ) : balance.data ? (
              `${formatTokenAmount(balance.data.value, current.gasDecimals)} ${current.gasSymbol}`
            ) : (
              t("panel.balanceUnavailable")
            )}
          </dd>
          {current?.id === ARC_TESTNET.id && (
            <dd className="col-span-2 text-xs text-muted-foreground">{t("panel.arcGasNote")}</dd>
          )}

          <dt className="text-muted-foreground">{t("panel.auth")}</dt>
          <dd className="text-right">
            <Badge variant={status === "signed-in" ? "secondary" : "outline"}>
              {status === "signed-in" ? t("panel.authSignedIn") : t("panel.authSignedOut")}
            </Badge>
          </dd>
        </dl>
        {status === "signed-out" && (
          <Button size="sm" disabled={signing.isPending} onClick={() => signing.mutate()}>
            {signing.isPending && <Spinner data-icon="inline-start" />}
            {signing.isPending ? t("wallet.checking") : t("wallet.signIn")}
          </Button>
        )}
        {signing.error && <ErrorAlert error={signing.error} />}
        {leaving.error && <ErrorAlert error={leaving.error} />}
      </DialogBody>
      <DialogFooter className="flex-wrap">
        <a
          className={buttonVariants({ variant: "outline", size: "sm" })}
          href={(current ?? ARC_TESTNET).faucetUrl}
          target="_blank"
          rel="noreferrer"
        >
          {t("panel.faucet")}
        </a>
        <a
          className={buttonVariants({ variant: "outline", size: "sm" })}
          href={addressUrl(current ?? ARC_TESTNET, connectedAddress)}
          target="_blank"
          rel="noreferrer"
        >
          {t("panel.explorer")}
        </a>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onClose();
            void openPicker({ view: "Connect" });
          }}
        >
          {t("panel.changeWallet")}
        </Button>
        <Button variant="destructive" size="sm" disabled={leaving.isPending} onClick={() => leaving.mutate()}>
          {leaving.isPending && <Spinner data-icon="inline-start" />}
          {t("wallet.disconnect")}
        </Button>
      </DialogFooter>
    </>
  );
}
