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

import { Badge } from "@/components/ui/badge";
import { isSetupComplete, type ListedAsset } from "@/lib/assets";
import { ARC_TESTNET } from "@/lib/chains";
import { setupKey, useAssetStore } from "./asset-store";
import { useI18n } from "./i18n";
import { assetTypeLabel } from "./i18n-labels";

export function AssetBadges({ asset }: { asset: ListedAsset }) {
  const { runningSetups } = useAssetStore();
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap gap-1">
      <Badge variant="secondary">{assetTypeLabel(t, asset.type)}</Badge>
      {isSetupComplete(asset) ? (
        <Badge variant="success">{t("badge.live")}</Badge>
      ) : runningSetups.includes(setupKey(asset.id, ARC_TESTNET.id)) ? (
        <Badge variant="outline">{t("common.settingUp")}</Badge>
      ) : (
        <Badge variant="outline" className="text-warning">
          {t("badge.interrupted")}
        </Badge>
      )}
    </div>
  );
}
