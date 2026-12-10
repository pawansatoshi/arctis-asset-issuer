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

import { HalfMoon, SunLight, WarningTriangle } from "iconoir-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  ARC_URL,
  CCTP_DOCS_URL,
  GITHUB_PROFILE_URL,
  SOURCE_REPO_URL,
  UPSTREAM_REPO_URL,
} from "./constants";
import { useI18n } from "./i18n";

export function TestnetBanner() {
  const { t } = useI18n();
  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
    >
      <WarningTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
      <p>
        <strong>{t("banner.title")}.</strong> {t("banner.body")}
      </p>
    </div>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const { t } = useI18n();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("theme.toggle")}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <SunLight className="hidden dark:block" />
      <HalfMoon className="dark:hidden" />
    </Button>
  );
}

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="mt-auto border-t px-4 py-6 text-sm text-muted-foreground">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
        <p className="kicker text-xs text-foreground">
          <a href={ARC_URL} target="_blank" rel="noreferrer" className="underline">
            {t("footer.powered")}
          </a>
        </p>
        <p>{t("footer.disclaimer")}</p>
        <nav className="flex flex-wrap gap-x-4 gap-y-1">
          <a className="underline" href={SOURCE_REPO_URL} target="_blank" rel="noreferrer">
            {t("footer.source")}
          </a>
          <a className="underline" href={GITHUB_PROFILE_URL} target="_blank" rel="noreferrer">
            {t("footer.profile")}
          </a>
          <a className="underline" href={UPSTREAM_REPO_URL} target="_blank" rel="noreferrer">
            {t("footer.upstream")}
          </a>
          <a className="underline" href={CCTP_DOCS_URL} target="_blank" rel="noreferrer">
            CCTP
          </a>
        </nav>
      </div>
    </footer>
  );
}
