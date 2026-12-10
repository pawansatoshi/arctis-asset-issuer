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

import { useI18n } from "../i18n";
import { NetworkMap } from "../network-map";
import { PageHeader } from "../page-header";

export default function NetworksPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader title={t("networks.title")} description={t("networks.description")} />
      <NetworkMap />
      <section className="rounded-lg border p-4 text-sm">
        <h2 className="kicker mb-1 text-xs">{t("fees.title")}</h2>
        <p className="text-muted-foreground">{t("fees.body")}</p>
      </section>
    </>
  );
}
