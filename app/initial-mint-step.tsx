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

import { Coins } from "iconoir-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isAddressEqual } from "viem";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { isSetupComplete } from "@/lib/assets";
import { formatTokenAmount, shortenHex } from "@/lib/format";
import { clearIntent, intentFrom, readStoredIntent, subscribeToIntents, type MintIntent } from "@/lib/initial-mint";
import { useAssetStore } from "./asset-store";
import { useI18n } from "./i18n";
import { fill } from "./i18n-labels";
import { MintDialog } from "./mint-dialog";
import { useAssetRecord } from "./use-asset";
import { useWallet } from "./wallet";

type InitialMintStepProps = {
  assetId: string;
  // Opens the review by itself once the token is live. The wizard sets it, so a launch carries
  // straight on to the mint step. The wallet confirmation is still the user's.
  autoOpen?: boolean;
};

// The mint chosen in the launch wizard, offered once the token is live. It never sends anything
// by itself: the button opens the mint review, where the wallet asks for its own confirmation.
// The choice stays until the mint is recorded or the issuer sets it aside, so a reload, a trip to
// the wallet app or a failed mint all leave this step where it was, and only the mint is retried.
export function InitialMintStep({ assetId, autoOpen = false }: InitialMintStepProps) {
  const record = useAssetRecord(assetId);
  const { address } = useWallet();
  const { t } = useI18n();
  // The intent the review was opened with. Kept while the dialog is up, so the receipt stays on
  // screen after the mint is recorded and the stored choice is cleared.
  const [shown, setShown] = useState<MintIntent | null>(null);
  const [autoHandled, setAutoHandled] = useState(false);
  const raw = useSyncExternalStore(
    subscribeToIntents,
    () => readStoredIntent(assetId),
    () => null,
  );
  const intent = useMemo(() => (address ? intentFrom(raw, assetId, address) : null), [raw, assetId, address]);
  const mints = record?.mints;
  // A mint that was sent, or finished, is the intent carried out. Only a reverted one leaves it open.
  const sent = mints?.some((mint) => mint.state === "pending") ?? false;
  const done = mints?.some((mint) => mint.state === "confirmed") ?? false;

  useEffect(() => {
    if (intent && done) clearIntent(assetId);
  }, [intent, done, assetId]);

  // A mint that was sent but never recorded as finished (the page closed, or the wallet app took
  // over) is checked once against the chain by the issuer, who alone can save how it ended. This
  // only reads the receipt: it never sends another transaction.
  const { finishMint } = useAssetStore();
  const pendingMint = mints?.find((mint) => mint.state === "pending");
  const reconciled = useRef<string | null>(null);
  const isIssuerNow = Boolean(record && address && isAddressEqual(address, record.asset.issuer));
  useEffect(() => {
    if (!pendingMint || !isIssuerNow || reconciled.current === pendingMint.id) return;
    reconciled.current = pendingMint.id;
    finishMint(pendingMint);
  }, [pendingMint, isIssuerNow, finishMint]);

  if (!record || !address) return null;
  const { asset } = record;
  const live = isSetupComplete(asset);
  const isIssuer = isAddressEqual(address, asset.issuer);
  const ready = intent !== null && live && !done;
  const autoCandidate = ready && autoOpen && !autoHandled && !sent && isIssuer ? intent : null;
  // Picked up once and then held, so the receipt stays up after the choice has been cleared.
  if (autoCandidate && !shown) setShown(autoCandidate);
  const dialogIntent = shown;

  return (
    <>
      {ready && intent && (
        <Alert>
          <Coins />
          <AlertTitle>{t("initial.title")}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span>
              {fill(t("initial.body"), {
                amount: formatTokenAmount(BigInt(intent.amount), intent.decimals),
                symbol: intent.symbol,
                recipient: shortenHex(intent.recipient),
              })}
            </span>
            {sent && <span>{t("initial.blockedPending")}</span>}
            {!isIssuer && <span>{t("initial.ownerOnly")}</span>}
            <span className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={!isIssuer} onClick={() => setShown(intent)}>
                {t("initial.mintNow")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => clearIntent(assetId)}>
                {t("initial.later")}
              </Button>
              <span className="text-xs text-muted-foreground">{t("initial.laterNote")}</span>
            </span>
          </AlertDescription>
        </Alert>
      )}
      {dialogIntent && (
        <MintDialog
          key={dialogIntent.operationId}
          asset={asset}
          intent={dialogIntent}
          open
          onOpenChange={(next) => {
            if (next) return;
            setShown(null);
            setAutoHandled(true);
          }}
        />
      )}
    </>
  );
}
