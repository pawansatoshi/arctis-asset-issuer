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

import type { Activity, MintState, TransferState } from "@/lib/activity";
import type { AssetType, RwaCategory, SetupStep } from "@/lib/assets";
import type { Route } from "@/lib/cctp/routes";
import { ARC_TESTNET } from "@/lib/chains";
import type { MessageKey } from "./messages-en";

export type Translate = (key: MessageKey) => string;

// Fills {name} placeholders in a message. Every occurrence is replaced.
export function fill(message: string, values: Record<string, string | number>) {
  return Object.entries(values).reduce(
    (text, [name, value]) => text.split(`{${name}}`).join(String(value)),
    message,
  );
}

// Splits a message around one placeholder, so a rich value (like a styled address) goes between.
export function splitAt(message: string, name: string): [string, string] {
  const [before, ...rest] = message.split(`{${name}}`);
  return [before, rest.join(`{${name}}`)];
}

// Labels for values whose English text comes from lib/. The values stay as they are.
const ASSET_TYPE_KEYS: Record<AssetType, MessageKey> = {
  community: "assetType.community",
  "real-world": "assetType.realWorld",
};

const ASSET_TYPE_DESCRIPTION_KEYS: Record<AssetType, MessageKey> = {
  community: "assetType.communityDesc",
  "real-world": "assetType.realWorldDesc",
};

const RWA_CATEGORY_KEYS: Record<RwaCategory, MessageKey> = {
  "Treasury bills": "rwa.category.treasuryBills",
  "Real estate": "rwa.category.realEstate",
  Commodities: "rwa.category.commodities",
  "Private credit": "rwa.category.privateCredit",
};

const TRANSFER_STATE_KEYS: Record<TransferState, MessageKey> = {
  "approval-required": "transferState.approval-required",
  "source-submitted": "transferState.source-submitted",
  "awaiting-attestation": "transferState.awaiting-attestation",
  delivering: "transferState.delivering",
  complete: "transferState.complete",
  "delivery-failed": "transferState.delivery-failed",
  "burn-failed": "transferState.burn-failed",
};

const MINT_STATE_KEYS: Record<MintState, MessageKey> = {
  pending: "activity.mintState.pending",
  confirmed: "activity.mintState.confirmed",
  reverted: "activity.mintState.reverted",
};

const ACTIVITY_KIND_KEYS: Record<Activity["kind"], MessageKey> = {
  setup: "activity.kind.setup",
  "network-setup": "activity.kind.network-setup",
  "issuer-mint": "activity.kind.issuer-mint",
  transfer: "activity.kind.transfer",
};

const SETUP_STEP_KEYS: Record<SetupStep["kind"], MessageKey> = {
  deploy: "setup.deployToken",
  "deploy-remote": "setup.sendDeployment",
  deliver: "setup.deployToken",
};

export const assetTypeLabel = (t: Translate, type: AssetType) => t(ASSET_TYPE_KEYS[type]);
export const assetTypeDescription = (t: Translate, type: AssetType) =>
  t(ASSET_TYPE_DESCRIPTION_KEYS[type]);
export const rwaCategoryLabel = (t: Translate, category: RwaCategory) => t(RWA_CATEGORY_KEYS[category]);
export const transferStateLabel = (t: Translate, state: TransferState) => t(TRANSFER_STATE_KEYS[state]);
export const mintStateLabel = (t: Translate, state: MintState) => t(MINT_STATE_KEYS[state]);
export const activityKindLabel = (t: Translate, kind: Activity["kind"]) => t(ACTIVITY_KIND_KEYS[kind]);
export const setupStepLabel = (t: Translate, kind: SetupStep["kind"]) => t(SETUP_STEP_KEYS[kind]);

export function routeLabel(t: Translate, route: Route) {
  return route.source.id === ARC_TESTNET.id
    ? route.destination.name
    : fill(t("transfer.routeFrom"), { destination: route.destination.name, source: route.source.name });
}
