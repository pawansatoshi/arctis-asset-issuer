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

import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle, Lock } from "iconoir-react";
import { useState } from "react";
import { formatUnits, isAddressEqual, type Address, type Hash } from "viem";
import { useConfig } from "wagmi";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { balanceOf, findDeployment, hasHoldings, supplyOnNetworks, type Asset, type ListedAsset } from "@/lib/assets";
import { ARC_TESTNET, addressUrl, transactionUrl } from "@/lib/chains";
import {
  formatAssetAmount,
  formatTokenAmount,
  parseAmount,
  parseRecipient,
  shortenHex,
} from "@/lib/format";
import { estimateMintCost, MintSentError } from "@/lib/cctp/mint";
import { DEFAULT_RATE_LIMIT_WHOLE_TOKENS } from "@/lib/cctp/config";
import { clearIntent, expectedSupply, type MintIntent } from "@/lib/initial-mint";
import { useAssetStore, type MintOrder } from "./asset-store";
import { CopyButton } from "./copy-button";
import { DetailList, DetailRow } from "./details";
import { ErrorAlert, HoldingsUnreadAlert } from "./error-alert";
import { ExplorerLink } from "./explorer-link";
import { useI18n } from "./i18n";
import { fill } from "./i18n-labels";
import { useWallet } from "./wallet";
import { WalletRequired } from "./wallet-required";

type Order = { recipient: Address; amount: bigint };

type Receipt = { order: MintOrder; transactionHash: Hash };

type Step =
  | { name: "form"; order: Order | null }
  | { name: "review"; order: MintOrder }
  | { name: "done"; receipt: Receipt };

const FORM_STEP: Step = { name: "form", order: null };

const MINT_FORM_ID = "mint-form";

type MintDialogProps = {
  asset: ListedAsset;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // The mint chosen in the launch wizard. The dialog opens on its review, with that exact
  // operation, and still waits for the wallet confirmation.
  intent?: MintIntent | null;
};

function stepFor(asset: ListedAsset, intent: MintIntent | null | undefined): Step {
  if (!intent || intent.assetId !== asset.id) return FORM_STEP;
  return {
    name: "review",
    order: { id: intent.operationId, assetId: asset.id, recipient: intent.recipient, amount: BigInt(intent.amount) },
  };
}

// Closing keeps the form, so a stray click outside loses nothing. After a mint, the next one starts fresh.
export function MintDialog({ asset, open, onOpenChange, intent }: MintDialogProps) {
  const [step, setStep] = useState<Step>(() => stepFor(asset, intent));

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen && step.name === "done") setStep(FORM_STEP);
      }}
    >
      <DialogContent>
        <MintSteps asset={asset} step={step} onStepChange={setStep} />
      </DialogContent>
    </Dialog>
  );
}

type MintStepsProps = {
  asset: ListedAsset;
  step: Step;
  onStepChange: (step: Step) => void;
};

function MintSteps({ asset, step, onStepChange }: MintStepsProps) {
  const { address } = useWallet();
  if (!address || !isAddressEqual(address, asset.issuer)) {
    return <IssuerRequired asset={asset} connected={address !== null} />;
  }

  if (step.name === "done") {
    return (
      <MintReceipt
        asset={asset}
        receipt={step.receipt}
        onMintMore={() => onStepChange(FORM_STEP)}
      />
    );
  }
  if (step.name === "review") {
    return (
      <MintReview
        asset={asset}
        order={step.order}
        onEdit={() => onStepChange({ name: "form", order: step.order })}
        onMinted={(receipt) => {
          // Sent and recorded: the wizard's choice has been carried out.
          clearIntent(asset.id);
          onStepChange({ name: "done", receipt });
        }}
      />
    );
  }

  return (
    <MintForm
      asset={asset}
      initialOrder={step.order}
      onReview={(order) =>
        onStepChange({
          name: "review",
          order: { ...order, id: crypto.randomUUID(), assetId: asset.id },
        })
      }
    />
  );
}

type IssuerRequiredProps = { asset: ListedAsset; connected: boolean };

function IssuerRequired({ asset, connected }: IssuerRequiredProps) {
  const { t } = useI18n();
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("common.mintTokens")}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        {connected ? (
          <Alert variant="destructive">
            <Lock />
            <AlertTitle>{t("mint.onlyIssuerTitle")}</AlertTitle>
            <AlertDescription>
              {fill(t("mint.onlyIssuerBody"), { symbol: asset.symbol })}
            </AlertDescription>
          </Alert>
        ) : (
          <WalletRequired description={t("mint.walletRequired")} />
        )}
      </DialogBody>
    </>
  );
}

type MintFormProps = {
  asset: ListedAsset;
  initialOrder: Order | null;
  onReview: (order: Order) => void;
};

function MintForm({ asset, initialOrder, onReview }: MintFormProps) {
  const { t } = useI18n();
  const [recipientText, setRecipientText] = useState(initialOrder?.recipient ?? "");
  const [amountText, setAmountText] = useState(
    initialOrder ? formatUnits(initialOrder.amount, asset.decimals) : "",
  );
  const [showErrors, setShowErrors] = useState(false);
  const recipient = parseRecipient(recipientText);
  const amount = parseAmount(amountText, asset.decimals);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("common.mintTokens")}</DialogTitle>
        <DialogDescription>
          {fill(t("mint.formDesc"), { symbol: asset.symbol, chain: ARC_TESTNET.name })}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <form
          id={MINT_FORM_ID}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (recipient === null || amount === null) {
              setShowErrors(true);
              return;
            }
            onReview({ recipient, amount });
          }}
        >
          <FieldGroup>
            <Field data-invalid={showErrors && recipient === null}>
              <FieldLabel htmlFor="recipient">{t("common.recipientWallet")}</FieldLabel>
              <Input
                id="recipient"
                className="font-mono"
                placeholder="0x…"
                value={recipientText}
                aria-invalid={showErrors && recipient === null}
                onChange={(event) => setRecipientText(event.target.value.trim())}
              />
              {showErrors && recipient === null && (
                <FieldError>{t("common.invalidRecipient")}</FieldError>
              )}
            </Field>
            <Field data-invalid={showErrors && amount === null}>
              <FieldLabel htmlFor="amount">{t("common.amount")}</FieldLabel>
              <Input
                id="amount"
                inputMode="decimal"
                placeholder={`0 ${asset.symbol}`}
                value={amountText}
                aria-invalid={showErrors && amount === null}
                onChange={(event) => setAmountText(event.target.value.trim())}
              />
              {showErrors && amount === null && (
                <FieldError>
                  {fill(t("common.amountError"), { decimals: asset.decimals })}
                </FieldError>
              )}
            </Field>
          </FieldGroup>
        </form>
      </DialogBody>
      <DialogFooter>
        <Button type="submit" form={MINT_FORM_ID}>
          {t("common.review")}
        </Button>
      </DialogFooter>
    </>
  );
}

type MintReviewProps = {
  asset: ListedAsset;
  order: MintOrder;
  onEdit: () => void;
  onMinted: (receipt: Receipt) => void;
};

function MintReview({ asset, order, onEdit, onMinted }: MintReviewProps) {
  const { mint } = useAssetStore();
  const { t } = useI18n();
  const wagmiConfig = useConfig();
  const fee = useQuery({
    queryKey: ["mint-cost", asset.id],
    queryFn: () => estimateMintCost(asset, wagmiConfig),
    // Shown inline, so a failed estimate doesn't replace the page.
    throwOnError: false,
  });
  // The supply on Arc, which is where the issuer mints, as it stands before this mint.
  const arcSupply = hasHoldings(asset) ? (findDeployment(asset, ARC_TESTNET.id)?.supply ?? null) : null;
  const minting = useMutation({
    mutationFn: () => mint(order),
    onSuccess: (transactionHash) => onMinted({ order, transactionHash }),
  });
  // Once sent, retrying only checks on the mint, so there's nothing to sign.
  const mintLabel = minting.error instanceof MintSentError ? t("common.checkAgain") : t("mint.signAndMint");

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("common.reviewTitle")}</DialogTitle>
        <DialogDescription>{t("common.checkBeforeSign")}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <DetailList>
          <DetailRow label={t("common.network")}>{ARC_TESTNET.name}</DetailRow>
          <DetailRow label={t("common.recipient")}>
            <span className="inline-flex items-center gap-1">
              <span className="font-mono">{shortenHex(order.recipient)}</span>
              <CopyButton value={order.recipient} label={t("wallet.copy")} />
            </span>
          </DetailRow>
          <DetailRow label={t("common.amount")}>{formatAssetAmount(order.amount, asset)}</DetailRow>
          <DetailRow label={t("mint.kind")}>{t("mint.kindValue")}</DetailRow>
          {hasHoldings(asset) && arcSupply !== null && (
            <>
              <DetailRow label={t("mint.currentSupply")}>{formatAssetAmount(arcSupply, asset)}</DetailRow>
              <DetailRow label={t("mint.supplyAfter")}>
                {formatAssetAmount(expectedSupply(arcSupply, order.amount), asset)}
              </DetailRow>
            </>
          )}
          <DetailRow label={t("mint.rateLimit")}>
            {fill(t("mint.rateLimitValue"), { limit: DEFAULT_RATE_LIMIT_WHOLE_TOKENS.toLocaleString("en-US") })}
          </DetailRow>
          <DetailRow label={t("mint.noMax")}>{t("mint.noMaxValue")}</DetailRow>
          <DetailRow label={t("mint.estimatedFee")}>
            {fee.data === undefined ? (
              <Spinner />
            ) : (
              `~${formatTokenAmount(fee.data, ARC_TESTNET.gasDecimals)} ${ARC_TESTNET.gasSymbol}`
            )}
          </DetailRow>
        </DetailList>
        {fee.error && <ErrorAlert error={fee.error} />}
        {minting.error && <ErrorAlert error={minting.error} />}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" disabled={minting.isPending} onClick={onEdit}>
          <ArrowLeft data-icon="inline-start" />
          {t("common.edit")}
        </Button>
        <Button disabled={minting.isPending} onClick={() => minting.mutate()}>
          {minting.isPending && <Spinner data-icon="inline-start" />}
          {minting.isPending ? t("mint.confirming") : mintLabel}
        </Button>
      </DialogFooter>
    </>
  );
}

type MintReceiptProps = {
  asset: ListedAsset;
  receipt: Receipt;
  onMintMore: () => void;
};

function MintReceipt({ asset, receipt, onMintMore }: MintReceiptProps) {
  const { t } = useI18n();
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CheckCircle className="text-success" />
          {t("mint.minted")}
        </DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DetailList>
          <DetailRow label={t("mint.amountMinted")}>{formatAssetAmount(receipt.order.amount, asset)}</DetailRow>
          <DetailRow label={t("common.recipient")}>
            <ExplorerLink href={addressUrl(ARC_TESTNET, receipt.order.recipient)} value={receipt.order.recipient} />
          </DetailRow>
          {hasHoldings(asset) && <MintedHoldings asset={asset} recipient={receipt.order.recipient} />}
          <DetailRow label={t("common.transaction")}>
            <ExplorerLink
              href={transactionUrl(ARC_TESTNET, receipt.transactionHash)}
              value={receipt.transactionHash}
            />
          </DetailRow>
        </DetailList>
        {!hasHoldings(asset) && <HoldingsUnreadAlert error={asset.holdingsError} />}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>{t("common.close")}</DialogClose>
        <Button onClick={onMintMore}>{t("mint.mintMore")}</Button>
      </DialogFooter>
    </>
  );
}

// The recipient's balance and the supply after the mint, read from the chain.
function MintedHoldings({ asset, recipient }: { asset: Asset; recipient: Address }) {
  const { t } = useI18n();
  const arc = findDeployment(asset, ARC_TESTNET.id);
  if (!arc) throw new Error(`${asset.symbol} has no deployment on ${ARC_TESTNET.name}`);
  return (
    <>
      <DetailRow label={fill(t("common.recipientBalanceOn"), { chain: ARC_TESTNET.name })}>
        {formatAssetAmount(balanceOf(arc, recipient), asset)}
      </DetailRow>
      <DetailRow label={t("common.supplyAll")}>{formatAssetAmount(supplyOnNetworks(asset), asset)}</DetailRow>
    </>
  );
}
