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

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Network, OpenNewWindow, WarningTriangle } from "iconoir-react";
import { Fragment } from "react";
import { isAddressEqual } from "viem";
import { useConfig } from "wagmi";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { findDeployment, isChainEnabled, setupOn, setupStepsOn, type SavedAsset } from "@/lib/assets";
import { estimateNetworkCost } from "@/lib/cctp/setup";
import { addressUrl, ARC_TESTNET, DESTINATION_CHAINS, type Chain } from "@/lib/chains";
import { formatTokenAmount } from "@/lib/format";
import { iris, isAnySetupRunning, networkCostKey, setupKey, useAssetStore } from "./asset-store";
import { DetailList, DetailRow } from "./details";
import { ErrorAlert } from "./error-alert";
import { ExplorerLink } from "./explorer-link";
import { useI18n } from "./i18n";
import { fill } from "./i18n-labels";
import { SetupProgress } from "./setup-progress";
import { useWallet } from "./wallet";

type NetworkState = "enabled" | "setting-up" | "not-enabled";
type NetworkCostQuery = Pick<UseQueryResult<Awaited<ReturnType<typeof estimateNetworkCost>>>, "data" | "error">;

// The networks holders can move the asset to from Arc. The issuer sees every one, to enable it.
export function AssetNetworks({ asset }: { asset: SavedAsset }) {
  const { address } = useWallet();
  if (address === null || !isAddressEqual(address, asset.issuer)) return <EnabledNetworks asset={asset} />;

  return (
    <div className="flex flex-col gap-4">
      {DESTINATION_CHAINS.map((chain, index) => (
        <Fragment key={chain.id}>
          {index > 0 && <Separator />}
          <NetworkRow asset={asset} chain={chain} />
        </Fragment>
      ))}
    </div>
  );
}

function EnabledNetworks({ asset }: { asset: SavedAsset }) {
  const { t } = useI18n();
  const enabled = DESTINATION_CHAINS.filter((chain) => isChainEnabled(asset, chain.id));
  if (enabled.length === 0) {
    return <p className="text-sm text-muted-foreground">
        {fill(t("assetNetworks.onlyOn"), { chain: ARC_TESTNET.name })}
      </p>;
  }
  return (
    <DetailList>
      {enabled.map((chain) => (
        <DetailRow key={chain.id} label={chain.name}>
          <TokenLink asset={asset} chain={chain} />
        </DetailRow>
      ))}
    </DetailList>
  );
}

function NetworkRow({ asset, chain }: { asset: SavedAsset; chain: Chain }) {
  const { runningSetups, failures } = useAssetStore();
  const { t } = useI18n();
  const wagmiConfig = useConfig();
  const key = setupKey(asset.id, chain.id);
  const state = networkState(asset, chain, runningSetups.includes(key), failures[key] !== undefined);
  const setup = setupOn(asset, chain.id);
  const nextStep = setupStepsOn(chain)[setup.transactions.length];
  const needsQuote = nextStep?.kind === "deploy-remote" && setup.sent?.state !== "pending";
  const cost = useQuery({
    queryKey: networkCostKey(asset.id, chain.id),
    queryFn: () => estimateNetworkCost(asset, chain, wagmiConfig, iris),
    enabled: needsQuote,
    // One network's failed quote only affects its own row.
    throwOnError: false,
  });
  const manualDelivery = needsQuote && !cost.error && cost.data?.forwarded === false;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-sm font-medium">{chain.name}</h3>
        <div className="flex items-center gap-2">
          {!chain.testedOnchain && <Badge variant="outline">{t("assetNetworks.notTested")}</Badge>}
          <NetworkBadge state={state} />
        </div>
      </div>
      {state === "enabled" && (
        <DetailList>
          <DetailRow label={t("common.token")}>
            <TokenLink asset={asset} chain={chain} />
          </DetailRow>
        </DetailList>
      )}
      {state === "setting-up" && (
        <>
          {needsQuote && (
            <>
              <SetupCost cost={cost} chain={chain} />
              <FaucetLink chain={ARC_TESTNET} />
            </>
          )}
          <SetupProgress asset={asset} chain={chain} allowManualDelivery={manualDelivery} />
          {nextStep?.kind === "deliver" && <DeliveryFunding chain={chain} />}
        </>
      )}
      {state === "not-enabled" && <EnableNetwork asset={asset} chain={chain} cost={cost} manualDelivery={manualDelivery} />}
    </section>
  );
}

// A network counts as setting up from its first saved step, or from a run that started or
// failed before saving one, so the failure and Resume stay in view.
function networkState(asset: SavedAsset, chain: Chain, running: boolean, failed: boolean): NetworkState {
  if (isChainEnabled(asset, chain.id)) return "enabled";
  const setup = setupOn(asset, chain.id);
  if (running || failed || setup.transactions.length > 0 || setup.sent !== null) return "setting-up";
  return "not-enabled";
}

function DeliveryFunding({ chain }: { chain: Chain }) {
  const { t } = useI18n();
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {fill(t("assetNetworks.feePaid"), { symbol: chain.gasSymbol, chain: chain.name })}
      </p>
      <FaucetLink chain={chain} />
    </>
  );
}

function NetworkBadge({ state }: { state: NetworkState }) {
  const { t } = useI18n();
  if (state === "enabled") return <Badge variant="success">{t("common.enabled")}</Badge>;
  if (state === "setting-up") return <Badge variant="outline">{t("common.settingUp")}</Badge>;
  return <Badge variant="secondary">{t("assetNetworks.notEnabled")}</Badge>;
}

function TokenLink({ asset, chain }: { asset: SavedAsset; chain: Chain }) {
  const { t } = useI18n();
  const deployment = findDeployment(asset, chain.id);
  // Every enabled network has a deploy, so this only shows while the records catch up.
  if (!deployment) return <span className="text-muted-foreground">{t("assetNetworks.notDeployed")}</span>;
  return <ExplorerLink href={addressUrl(chain, deployment.tokenAddress)} value={deployment.tokenAddress} />;
}

function SetupCost({ cost, chain }: { cost: NetworkCostQuery; chain: Chain }) {
  const { t } = useI18n();
  if (cost.error) return <ErrorAlert error={cost.error} />;
  return (
    <>
      <DetailList>
        <DetailRow label={fill(t("assetNetworks.estimatedCost"), { chain: ARC_TESTNET.name })}>
          {cost.data === undefined ? (
            <Spinner />
          ) : (
            `~${formatTokenAmount(cost.data.total, ARC_TESTNET.gasDecimals)} ${ARC_TESTNET.gasSymbol}`
          )}
        </DetailRow>
      </DetailList>
      {cost.data?.forwarded === false && (
        <Alert variant="warning">
          <WarningTriangle />
          <AlertTitle>{fill(t("assetNetworks.gasRequired"), { symbol: chain.gasSymbol, chain: chain.name })}</AlertTitle>
          <AlertDescription>
            {fill(t("assetNetworks.forwardingUnavailable"), { chain: chain.name })}
            <FaucetLink chain={chain} />
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}

function FaucetLink({ chain }: { chain: Chain }) {
  const { t } = useI18n();
  return (
    <a
      href={chain.faucetUrl}
      target="_blank"
      rel="noreferrer"
      className={buttonVariants({ variant: "link", size: "sm", className: "self-start" })}
    >
      {fill(t("assetNetworks.faucet"), { symbol: chain.gasSymbol })}
      <OpenNewWindow data-icon="inline-end" />
    </a>
  );
}

// What enabling costs and where to get the USDC. Waits while any of the asset's setups runs.
function EnableNetwork({ asset, chain, cost, manualDelivery }: {
  asset: SavedAsset;
  chain: Chain;
  cost: NetworkCostQuery;
  manualDelivery: boolean;
}) {
  const { runningSetups, enableNetwork } = useAssetStore();
  const { t } = useI18n();
  const running = runningSetups.includes(setupKey(asset.id, chain.id));
  const anyRunning = isAnySetupRunning(runningSetups, asset.id);

  return (
    <div className="flex flex-col gap-3">
      <SetupCost cost={cost} chain={chain} />
      {cost.data?.forwarded === true && !cost.error && (
        <p className="text-sm text-muted-foreground">
          {fill(t("assetNetworks.oneTransaction"), { arc: ARC_TESTNET.name, chain: chain.name })}
        </p>
      )}
      {!chain.testedOnchain && (
        <p className="text-sm text-muted-foreground">
          {t("assetNetworks.awaitingTest")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={anyRunning} onClick={() => enableNetwork(asset, chain, manualDelivery)}>
          {running ? <Spinner data-icon="inline-start" /> : <Network data-icon="inline-start" />}
          {manualDelivery ? t("assetNetworks.enableManual") : t("assetNetworks.enable")}
        </Button>
        <FaucetLink chain={ARC_TESTNET} />
      </div>
    </div>
  );
}
