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
import { ArrowLeft, MediaImage, Rocket, Upload } from "iconoir-react";
import Link from "next/link";
import { useRef, useState } from "react";
import type { Address } from "viem";
import { useConfig } from "wagmi";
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
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_DECIMALS,
  IMAGE_TYPES,
  isSetupComplete,
  MAX_DECIMALS,
  MAX_DESCRIPTION_LENGTH,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_MEGABYTES,
  MAX_NAME_LENGTH,
  MAX_SYMBOL_LENGTH,
  RWA_CATEGORIES,
  type AssetConfig,
  type AssetType,
  type RwaCategory,
} from "@/lib/assets";
import { checkInitialQuantity, clearIntent, expectedSupply, saveIntent, type InitialMintMode } from "@/lib/initial-mint";
import { newSalt } from "@/lib/cctp/encoding";
import { estimateLaunchCost } from "@/lib/cctp/setup";
import { ARC_TESTNET } from "@/lib/chains";
import { formatAssetAmount, formatTokenAmount, shortenHex } from "@/lib/format";
import { AssetAvatar } from "./asset-avatar";
import { AssetContracts } from "./asset-contracts";
import { useAssetStore } from "./asset-store";
import { DetailList, DetailRow } from "./details";
import { ErrorAlert } from "./error-alert";
import { assetTypeDescription, assetTypeLabel, fill, rwaCategoryLabel, type Translate } from "./i18n-labels";
import { useI18n } from "./i18n";
import { LoadingSkeleton } from "./loading-skeleton";
import { MintingPermissions } from "./minting-permissions";
import { InitialMintFields } from "./initial-mint-fields";
import { InitialMintStep } from "./initial-mint-step";
import { MintDialog } from "./mint-dialog";
import { assetPath } from "./nav-items";
import { DemoInformationAlert, RealWorldDetailsList } from "./real-world-details";
import { SetupProgress } from "./setup-progress";
import { ConnectWalletButton } from "./connect-wallet";
import { CopyButton } from "./copy-button";
import { useAsset } from "./use-asset";
import { useWallet } from "./wallet";

const ASSET_TYPES: AssetType[] = ["community", "real-world"];

// Uppercase letters and digits only, like most tickers.
const SYMBOL_PATTERN = new RegExp(`^[A-Z0-9]{1,${MAX_SYMBOL_LENGTH}}$`);
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const WEB_PROTOCOLS = ["http:", "https:"];

// The chosen file, and a local URL to preview it before it's uploaded.
type DraftImage = { file: File; previewUrl: string };

type Step =
  | { name: "configure" }
  | { name: "review"; config: AssetConfig; image: DraftImage; initialMint: bigint | null }
  | { name: "launched"; assetId: string };

const CONFIGURE_STEP: Step = { name: "configure" };

const CONFIGURE_FORM_ID = "create-asset-form";

type Draft = {
  type: AssetType;
  name: string;
  symbol: string;
  description: string;
  image: DraftImage | null;
  decimals: string;
  issuerName: string;
  category: RwaCategory;
  underlyingDescription: string;
  documentUrl: string;
  // What to mint right after the launch, if anything. A launch itself always starts at zero.
  mintMode: InitialMintMode;
  mintQuantity: string;
};

const EMPTY_DRAFT: Draft = {
  type: "community",
  name: "",
  symbol: "",
  description: "",
  image: null,
  decimals: String(DEFAULT_DECIMALS),
  issuerName: "",
  category: RWA_CATEGORIES[0],
  underlyingDescription: "",
  documentUrl: "",
  mintMode: "zero",
  mintQuantity: "",
};

type DraftErrors = Partial<Record<keyof Draft, string>>;

// Only web links, so a document link can't run script.
function isWebUrl(value: string) {
  return URL.canParse(value) && WEB_PROTOCOLS.includes(new URL(value).protocol);
}

function isFilledWithin(value: string, maxLength: number) {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLength;
}

function validateTokenDetails(draft: Draft, t: Translate): DraftErrors {
  const errors: DraftErrors = {};
  if (!isFilledWithin(draft.name, MAX_NAME_LENGTH)) {
    errors.name = fill(t("create.err.name"), { max: MAX_NAME_LENGTH });
  }
  if (!SYMBOL_PATTERN.test(draft.symbol)) {
    errors.symbol = fill(t("create.err.symbol"), { max: MAX_SYMBOL_LENGTH });
  }
  if (!isFilledWithin(draft.description, MAX_DESCRIPTION_LENGTH)) {
    errors.description = fill(t("create.err.description"), { max: MAX_DESCRIPTION_LENGTH });
  }
  if (!draft.image) {
    errors.image = t("create.err.imageMissing");
  } else if (!IMAGE_TYPES.includes(draft.image.file.type)) {
    errors.image = t("create.err.imageType");
  } else if (draft.image.file.size > MAX_IMAGE_BYTES) {
    errors.image = fill(t("create.err.imageSize"), { max: MAX_IMAGE_MEGABYTES });
  }
  if (!WHOLE_NUMBER_PATTERN.test(draft.decimals) || Number(draft.decimals) > MAX_DECIMALS) {
    errors.decimals = fill(t("create.err.decimals"), { max: MAX_DECIMALS });
  }
  return errors;
}

function validateRealWorldDetails(draft: Draft, t: Translate): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.issuerName.trim()) errors.issuerName = t("create.err.issuerName");
  if (!draft.underlyingDescription.trim()) {
    errors.underlyingDescription = t("create.err.underlying");
  }
  const documentUrl = draft.documentUrl.trim();
  if (documentUrl && !isWebUrl(documentUrl)) {
    errors.documentUrl = t("create.err.documentUrl");
  }
  return errors;
}

const MINT_PROBLEM_KEYS = {
  empty: "mint0.err.empty",
  invalid: "mint0.err.invalid",
  tooManyDecimals: "mint0.err.tooManyDecimals",
  zero: "mint0.err.zero",
  tooLarge: "mint0.err.tooLarge",
} as const;

// The decimals as the form holds them, or null while the field isn't a valid number.
function draftDecimals(draft: Draft) {
  return WHOLE_NUMBER_PATTERN.test(draft.decimals) && Number(draft.decimals) <= MAX_DECIMALS
    ? Number(draft.decimals)
    : null;
}

function validateInitialMint(draft: Draft, t: Translate): DraftErrors {
  const decimals = draftDecimals(draft);
  if (draft.mintMode !== "initial" || decimals === null) return {};
  const check = checkInitialQuantity(draft.mintQuantity, decimals);
  return check.ok ? {} : { mintQuantity: fill(t(MINT_PROBLEM_KEYS[check.problem]), { decimals }) };
}

function validateDraft(draft: Draft, t: Translate): DraftErrors {
  const mint = validateInitialMint(draft, t);
  if (draft.type === "community") return { ...validateTokenDetails(draft, t), ...mint };
  return { ...validateTokenDetails(draft, t), ...validateRealWorldDetails(draft, t), ...mint };
}

// The base units to mint after launch, or null for a zero-supply launch.
function initialMintOf(draft: Draft) {
  const decimals = draftDecimals(draft);
  if (draft.mintMode !== "initial" || decimals === null) return null;
  const check = checkInitialQuantity(draft.mintQuantity, decimals);
  return check.ok ? check.amount : null;
}

function toConfig(draft: Draft): AssetConfig {
  const details = {
    name: draft.name.trim(),
    symbol: draft.symbol,
    description: draft.description.trim(),
    decimals: Number(draft.decimals),
  };
  if (draft.type === "community") return { ...details, type: "community" };
  return {
    ...details,
    type: "real-world",
    realWorld: {
      issuerName: draft.issuerName.trim(),
      category: draft.category,
      underlyingDescription: draft.underlyingDescription.trim(),
      documentUrl: draft.documentUrl.trim() || null,
    },
  };
}

type CreateAssetDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Closing keeps the draft, so a stray click outside loses nothing. After a launch, the next one starts fresh.
export function CreateAssetDialog({ open, onOpenChange }: CreateAssetDialogProps) {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [step, setStep] = useState(CONFIGURE_STEP);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen && step.name === "launched") setStep(CONFIGURE_STEP);
      }}
    >
      <DialogContent>
        {step.name === "launched" && <LaunchProgress assetId={step.assetId} />}
        {step.name === "review" && (
          <Review
            config={step.config}
            image={step.image}
            initialMint={step.initialMint}
            onBack={() => setStep(CONFIGURE_STEP)}
            onLaunched={(assetId) => {
              setDraft(EMPTY_DRAFT);
              setStep({ name: "launched", assetId });
            }}
          />
        )}
        {step.name === "configure" && (
          <Configure
            draft={draft}
            onChange={(change) => setDraft((current) => ({ ...current, ...change }))}
            onReview={(config, image, initialMint) => setStep({ name: "review", config, image, initialMint })}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type SectionProps = {
  title: string;
  children: React.ReactNode;
};

function Section({ title, children }: SectionProps) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="font-heading text-base leading-subhead">{title}</h3>
      {children}
    </section>
  );
}

type ConfigureProps = {
  draft: Draft;
  onChange: (change: Partial<Draft>) => void;
  onReview: (config: AssetConfig, image: DraftImage, initialMint: bigint | null) => void;
};

function Configure({ draft, onChange, onReview }: ConfigureProps) {
  const [readFailed, setReadFailed] = useState(false);
  const { address } = useWallet();
  const { t } = useI18n();
  const [showErrors, setShowErrors] = useState(false);
  const errors = validateDraft(draft, t);
  const errorFor = (field: keyof Draft) => (showErrors ? errors[field] : undefined);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("assets.create")}</DialogTitle>
        <DialogDescription>{t("create.warning")}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <form
          id={CONFIGURE_FORM_ID}
          className="flex flex-col gap-6"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (Object.keys(errors).length > 0 || !draft.image) {
              setShowErrors(true);
              return;
            }
            onReview(toConfig(draft), draft.image, initialMintOf(draft));
          }}
        >
          <FieldSet>
            <FieldLegend>{t("create.assetType")}</FieldLegend>
            <RadioGroup
              value={draft.type}
              onValueChange={(value) => {
                const type = ASSET_TYPES.find((option) => option === value);
                if (type) onChange({ type });
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              {ASSET_TYPES.map((type) => (
                <FieldLabel key={type} htmlFor={type}>
                  <Field orientation="horizontal">
                    <RadioGroupItem id={type} value={type} />
                    <FieldContent>
                      <FieldTitle>{assetTypeLabel(t, type)}</FieldTitle>
                      <FieldDescription>{assetTypeDescription(t, type)}</FieldDescription>
                    </FieldContent>
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          </FieldSet>

          <FieldSet>
            <FieldLegend>{t("create.tokenDetails")}</FieldLegend>
            <FieldGroup>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={Boolean(errorFor("name"))}>
                  <FieldLabel htmlFor="name">{t("common.name")}</FieldLabel>
                  <Input
                    id="name"
                    placeholder={t("create.namePlaceholder")}
                    maxLength={MAX_NAME_LENGTH}
                    value={draft.name}
                    aria-invalid={Boolean(errorFor("name"))}
                    onChange={(event) => onChange({ name: event.target.value })}
                  />
                  <FieldError>{errorFor("name")}</FieldError>
                </Field>
                <Field data-invalid={Boolean(errorFor("symbol"))}>
                  <FieldLabel htmlFor="symbol">{t("common.symbol")}</FieldLabel>
                  <Input
                    id="symbol"
                    placeholder={t("create.symbolPlaceholder")}
                    maxLength={MAX_SYMBOL_LENGTH}
                    value={draft.symbol}
                    aria-invalid={Boolean(errorFor("symbol"))}
                    onChange={(event) =>
                      onChange({ symbol: event.target.value.toUpperCase() })
                    }
                  />
                  <FieldError>{errorFor("symbol")}</FieldError>
                </Field>
              </div>
              <Field data-invalid={Boolean(errorFor("description"))}>
                <FieldLabel htmlFor="description">{t("common.description")}</FieldLabel>
                <Textarea
                  id="description"
                  placeholder={t("create.descriptionPlaceholder")}
                  value={draft.description}
                  aria-invalid={Boolean(errorFor("description"))}
                  onChange={(event) => onChange({ description: event.target.value })}
                />
                <FieldDescription
                  aria-live="polite"
                  className={draft.description.trim().length > MAX_DESCRIPTION_LENGTH ? "text-destructive" : undefined}
                >
                  {fill(t("create.descCounter"), { count: draft.description.trim().length, max: MAX_DESCRIPTION_LENGTH })}
                </FieldDescription>
                <FieldError>{errorFor("description")}</FieldError>
              </Field>
              <Field data-invalid={Boolean(errorFor("decimals"))}>
                <FieldLabel htmlFor="decimals">{t("common.decimals")}</FieldLabel>
                <Input
                  id="decimals"
                  type="number"
                  min={0}
                  max={MAX_DECIMALS}
                  step={1}
                  value={draft.decimals}
                  aria-invalid={Boolean(errorFor("decimals"))}
                  onChange={(event) => onChange({ decimals: event.target.value })}
                />
                <FieldDescription>{t("create.decimalsHint")}</FieldDescription>
                <FieldError>{errorFor("decimals")}</FieldError>
              </Field>
              <Field data-invalid={Boolean(errorFor("image"))}>
                <FieldLabel htmlFor="image">{t("common.image")}</FieldLabel>
                <ImageDropArea
                  image={draft.image}
                  symbol={draft.symbol}
                  invalid={Boolean(errorFor("image"))}
                  onChoose={async (picked) => {
                    // Phone browsers hand over a handle that stops working once the page goes to the
                    // background, as it does while a wallet app opens. Reading the bytes now keeps
                    // the logo usable until the launch uploads it.
                    let file: File;
                    try {
                      file = new File([await picked.arrayBuffer()], picked.name, {
                        type: picked.type,
                        lastModified: picked.lastModified,
                      });
                    } catch {
                      setReadFailed(true);
                      return;
                    }
                    setReadFailed(false);
                    if (draft.image) URL.revokeObjectURL(draft.image.previewUrl);
                    onChange({ image: { file, previewUrl: URL.createObjectURL(file) } });
                  }}
                />
                <FieldError>{readFailed ? t("create.err.imageUnreadable") : errorFor("image")}</FieldError>
              </Field>
            </FieldGroup>
          </FieldSet>

          {draft.type === "real-world" && (
            <RealWorldFields draft={draft} errorFor={errorFor} onChange={onChange} />
          )}

          <InitialMintFields
            value={{ mode: draft.mintMode, quantity: draft.mintQuantity }}
            decimals={draftDecimals(draft)}
            symbol={draft.symbol}
            showErrors={showErrors}
            onChange={(value) => onChange({ mintMode: value.mode, mintQuantity: value.quantity })}
          />
        </form>
      </DialogBody>
      <DialogFooter>
        {address ? (
          <Button type="submit" form={CONFIGURE_FORM_ID}>
            {t("common.review")}
          </Button>
        ) : (
          <ConnectWalletButton />
        )}
      </DialogFooter>
    </>
  );
}

type ImageDropAreaProps = {
  image: DraftImage | null;
  symbol: string;
  invalid: boolean;
  onChoose: (file: File) => void | Promise<void>;
};

function ImageDropArea({ image, symbol, invalid, onChoose }: ImageDropAreaProps) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const chooseFirst = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onChoose(file);
  };

  return (
    <Item
      variant="outline"
      data-dragging={dragging}
      data-invalid={invalid}
      className="border-dashed data-[dragging=true]:border-primary data-[dragging=true]:bg-muted data-[invalid=true]:border-destructive"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        // Moving onto a child also fires a leave. Only leaving the area counts.
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
          return;
        }
        setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        chooseFirst(event.dataTransfer.files);
      }}
    >
      {image ? (
        <ItemMedia>
          <AssetAvatar imageUrl={image.previewUrl} symbol={symbol} />
        </ItemMedia>
      ) : (
        <ItemMedia variant="icon">
          <MediaImage />
        </ItemMedia>
      )}
      <ItemContent>
        <ItemTitle>{t("create.imageSelect")}</ItemTitle>
        <ItemDescription>{t("create.imageDrag")}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          <Upload data-icon="inline-start" />
          {image ? t("create.replace") : t("create.upload")}
        </Button>
        {/* The button opens it, so it skips the tab order. */}
        <Input
          id="image"
          ref={input}
          type="file"
          accept={IMAGE_TYPES.join(",")}
          tabIndex={-1}
          className="sr-only"
          aria-invalid={invalid}
          onChange={(event) => chooseFirst(event.target.files)}
        />
      </ItemActions>
    </Item>
  );
}

type RealWorldFieldsProps = {
  draft: Draft;
  errorFor: (field: keyof Draft) => string | undefined;
  onChange: (change: Partial<Draft>) => void;
};

function RealWorldFields({ draft, errorFor, onChange }: RealWorldFieldsProps) {
  const { t } = useI18n();
  return (
    <FieldSet>
      <FieldLegend className="mb-4">{t("assetType.realWorld")}</FieldLegend>
      <DemoInformationAlert />
      <FieldGroup>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field data-invalid={Boolean(errorFor("issuerName"))}>
            <FieldLabel htmlFor="issuer-name">{t("create.issuerName")}</FieldLabel>
            <Input
              id="issuer-name"
              value={draft.issuerName}
              aria-invalid={Boolean(errorFor("issuerName"))}
              onChange={(event) => onChange({ issuerName: event.target.value })}
            />
            <FieldError>{errorFor("issuerName")}</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="category">{t("create.category")}</FieldLabel>
            <Select
              value={draft.category}
              onValueChange={(value) => {
                const category = RWA_CATEGORIES.find((option) => option === value);
                if (category) onChange({ category });
              }}
            >
              <SelectTrigger id="category" className="w-full">
                <SelectValue>{(value: RwaCategory) => rwaCategoryLabel(t, value)}</SelectValue>
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {RWA_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {rwaCategoryLabel(t, category)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field data-invalid={Boolean(errorFor("underlyingDescription"))}>
          <FieldLabel htmlFor="underlying">{t("create.underlying")}</FieldLabel>
          <Textarea
            id="underlying"
            placeholder={t("create.underlyingPlaceholder")}
            value={draft.underlyingDescription}
            aria-invalid={Boolean(errorFor("underlyingDescription"))}
            onChange={(event) =>
              onChange({ underlyingDescription: event.target.value })
            }
          />
          <FieldError>{errorFor("underlyingDescription")}</FieldError>
        </Field>
        <Field data-invalid={Boolean(errorFor("documentUrl"))}>
          <FieldLabel htmlFor="document">
            {t("create.document")}
            <span className="text-muted-foreground">{t("create.optional")}</span>
          </FieldLabel>
          <Input
            id="document"
            type="url"
            placeholder="https://"
            value={draft.documentUrl}
            aria-invalid={Boolean(errorFor("documentUrl"))}
            onChange={(event) => onChange({ documentUrl: event.target.value })}
          />
          <FieldError>{errorFor("documentUrl")}</FieldError>
        </Field>
      </FieldGroup>
    </FieldSet>
  );
}

type ReviewProps = {
  config: AssetConfig;
  image: DraftImage;
  // Base units to mint after the launch, or null to start at zero and mint later.
  initialMint: bigint | null;
  onBack: () => void;
  onLaunched: (assetId: string) => void;
};

function Review({ config, image, initialMint, onBack, onLaunched }: ReviewProps) {
  const { address } = useWallet();
  const { t } = useI18n();
  const { launchAsset } = useAssetStore();
  // Made once per review, so retrying a failed launch can't create a second asset.
  const [assetId] = useState(() => crypto.randomUUID());
  // Kept with the asset ID, so a retried launch registers under the same cross-chain ID.
  const [salt] = useState(newSalt);
  // The mint's own operation ID, made once per review like the asset's. The mint is recorded under
  // it, so however often it is retried it can only ever be one mint.
  const [mintOperationId] = useState(() => crypto.randomUUID());
  const launching = useMutation({
    mutationFn: async (issuer: Address) => {
      // Kept before anything is sent, so a reload or a trip to the wallet app can't lose the choice.
      // It only remembers what was asked for. Minting still waits for its own confirmation.
      if (initialMint === null) {
        clearIntent(assetId);
      } else {
        saveIntent({
          operationId: mintOperationId,
          assetId,
          issuer,
          chainId: "arc-testnet",
          recipient: issuer,
          amount: initialMint.toString(),
          symbol: config.symbol,
          decimals: config.decimals,
        });
      }
      await launchAsset({ id: assetId, issuer, config, image: image.file, salt });
    },
    onSuccess: () => onLaunched(assetId),
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("common.reviewTitle")}</DialogTitle>
        <DialogDescription>{t("create.reviewDesc")}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Section title={t("common.token")}>
          <DetailList>
            <DetailRow label={t("common.type")}>{assetTypeLabel(t, config.type)}</DetailRow>
            <DetailRow label={t("common.image")}>
              <AssetAvatar imageUrl={image.previewUrl} symbol={config.symbol} />
            </DetailRow>
            <DetailRow label={t("common.name")}>{config.name}</DetailRow>
            <DetailRow label={t("common.symbol")}>{config.symbol}</DetailRow>
            <DetailRow label={t("common.description")}>{config.description}</DetailRow>
            <DetailRow label={t("common.decimals")}>{config.decimals}</DetailRow>
            <DetailRow label={t("review.startSupply")}>{`0 ${config.symbol}`}</DetailRow>
            <DetailRow label={t("review.initialMint")}>
              {initialMint === null
                ? t("review.noInitialMint")
                : formatAssetAmount(initialMint, config)}
            </DetailRow>
            <DetailRow label={t("review.supplyAfter")}>
              {formatAssetAmount(expectedSupply(BigInt(0), initialMint ?? BigInt(0)), config)}
            </DetailRow>
            {initialMint !== null && address && (
              <DetailRow label={t("review.recipient")}>
                <span className="font-mono">{shortenHex(address)}</span>
              </DetailRow>
            )}
            {address && (
              <DetailRow label={t("create.issuerWallet")}>
                <span className="inline-flex items-center gap-1">
                  <span className="font-mono">{shortenHex(address)}</span>
                  <CopyButton value={address} label={t("wallet.copy")} />
                </span>
              </DetailRow>
            )}
          </DetailList>
        </Section>
        {address && (
          <>
            <Separator />
            <Section title={t("common.mintingPermissions")}>
              {/* Launched on Arc only; other networks are enabled later. */}
              <MintingPermissions issuer={address} networks={[]} />
            </Section>
          </>
        )}
        <Separator />
        <Section title={t("create.enabledNetworks")}>
          {address ? (
            <>
              <EstimatedCosts issuer={address} config={config} />
              <DetailList>
                <DetailRow label={t("review.mintFee")}>
                  {initialMint === null ? t("review.noInitialMint") : t("review.mintFeeLater")}
                </DetailRow>
                <DetailRow label={t("review.confirmations")}>
                  {initialMint === null ? t("review.confirmZero") : t("review.confirmInitial")}
                </DetailRow>
                <DetailRow label={t("review.permissions")}>{t("review.permissionsValue")}</DetailRow>
              </DetailList>
              <p className="text-sm text-muted-foreground">{t("review.noMax")}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t("create.connectToEstimate")}</p>
          )}
        </Section>
        {config.type === "real-world" && (
          <>
            <Separator />
            <Section title={t("assetType.realWorld")}>
              <RealWorldDetailsList details={config.realWorld} />
            </Section>
          </>
        )}
        {launching.error && <ErrorAlert error={launching.error} />}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" disabled={launching.isPending} onClick={onBack}>
          <ArrowLeft data-icon="inline-start" />
          {t("common.edit")}
        </Button>
        {address ? (
          <Button disabled={launching.isPending} onClick={() => launching.mutate(address)}>
            {launching.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Rocket data-icon="inline-start" />
            )}
            {t("create.launch")}
          </Button>
        ) : (
          <ConnectWalletButton />
        )}
      </DialogFooter>
    </>
  );
}

// One deploy transaction, paid in Arc's gas token. A launch sets up Arc only.
function EstimatedCosts({ issuer, config }: { issuer: Address; config: AssetConfig }) {
  const wagmiConfig = useConfig();
  const { t } = useI18n();
  const chain = ARC_TESTNET;
  const costs = useQuery({
    queryKey: ["launch-cost", issuer, config],
    queryFn: () => estimateLaunchCost(issuer, config, wagmiConfig),
    // Shown inline, so a failed estimate doesn't replace the page and lose the form.
    throwOnError: false,
  });
  if (costs.error) return <ErrorAlert error={costs.error} />;
  const cost = costs.data;
  return (
    <DetailList>
      <DetailRow label={fill(t("create.deployOn"), { chain: chain.name })}>
        {cost === undefined ? (
          <Spinner />
        ) : (
          `~${formatTokenAmount(cost, chain.gasDecimals)} ${chain.gasSymbol}`
        )}
      </DetailRow>
    </DetailList>
  );
}

function LaunchProgress({ assetId }: { assetId: string }) {
  const asset = useAsset(assetId);
  const { t } = useI18n();
  const [minting, setMinting] = useState(false);
  if (!asset) return <LoadingSkeleton />;
  const complete = isSetupComplete(asset);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{fill(t(complete ? "create.isLive" : "create.launching"), { symbol: asset.symbol })}</DialogTitle>
        <DialogDescription>
          {t(complete ? "create.liveDesc" : "create.launchingDesc")}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Section title={t("common.setup")}>
          <SetupProgress asset={asset} chain={ARC_TESTNET} />
        </Section>
        {complete && <InitialMintStep assetId={asset.id} autoOpen />}
        {complete && (
          <>
            <Separator />
            <Section title={t("common.contracts")}>
              <AssetContracts asset={asset} />
            </Section>
          </>
        )}
      </DialogBody>
      {complete && (
        <DialogFooter>
          <Link href={assetPath(asset.id)} className={buttonVariants({ variant: "outline" })}>
            {t("create.viewAsset")}
          </Link>
          <Button onClick={() => setMinting(true)}>{t("common.mintTokens")}</Button>
          <MintDialog asset={asset} open={minting} onOpenChange={setMinting} />
        </DialogFooter>
      )}
    </>
  );
}
