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

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ARC_TESTNET, CHAINS, DESTINATION_CHAINS, type Chain } from "@/lib/chains";
import { useI18n } from "./i18n";

const SIZE = 320;
const CENTER = SIZE / 2;
const RADIUS = 120;

// Spokes are spread evenly around Arc, starting at the top.
function position(index: number, count: number) {
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
  return { x: CENTER + RADIUS * Math.cos(angle), y: CENTER + RADIUS * Math.sin(angle) };
}

// A hub-and-spoke picture of the routes the app supports. Arc is always one end, so there are no
// spokes between two destination networks. Experimental networks are drawn dashed, and the
// "verified" flag comes straight from lib/chains.ts, never from the picture.
export function NetworkMap() {
  const { t } = useI18n();
  const [selected, setSelected] = useState<Chain>(ARC_TESTNET);

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,22rem)_1fr]">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="group"
        aria-label={t("networks.title")}
        className="mx-auto w-full max-w-sm"
      >
        {DESTINATION_CHAINS.map((chain, index) => {
          const { x, y } = position(index, DESTINATION_CHAINS.length);
          return (
            <line
              key={chain.id}
              x1={CENTER}
              y1={CENTER}
              x2={x}
              y2={y}
              stroke="currentColor"
              strokeWidth={selected.id === chain.id ? 2.5 : 1.25}
              strokeDasharray={chain.testedOnchain ? undefined : "4 4"}
              className="text-primary/60"
            >
              {selected.id === chain.id && (
                <animate attributeName="stroke-dashoffset" from="16" to="0" dur="1s" repeatCount="indefinite" />
              )}
            </line>
          );
        })}
        {CHAINS.map((chain) => {
          const hub = chain.id === ARC_TESTNET.id;
          const index = DESTINATION_CHAINS.findIndex((candidate) => candidate.id === chain.id);
          const { x, y } = hub ? { x: CENTER, y: CENTER } : position(index, DESTINATION_CHAINS.length);
          const active = selected.id === chain.id;
          return (
            <g
              key={chain.id}
              role="button"
              tabIndex={0}
              aria-label={chain.name}
              aria-pressed={active}
              className="cursor-pointer outline-none"
              onClick={() => setSelected(chain)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") setSelected(chain);
              }}
            >
              <circle
                cx={x}
                cy={y}
                r={hub ? 34 : 26}
                className={active ? "fill-primary" : "fill-card"}
                stroke="currentColor"
                strokeWidth={active ? 3 : 1.5}
                strokeDasharray={chain.testedOnchain ? undefined : "3 3"}
              />
              <text
                x={x}
                y={y + 4}
                textAnchor="middle"
                className={`font-mono text-[9px] ${active ? "fill-primary-foreground" : "fill-foreground"}`}
              >
                {hub ? "ARC" : chain.name.split(" ")[0].slice(0, 9)}
              </text>
            </g>
          );
        })}
      </svg>
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {selected.name}
            {selected.id === ARC_TESTNET.id && <Badge>{t("networks.hub")}</Badge>}
            <Badge variant={selected.testedOnchain ? "secondary" : "outline"}>
              {selected.testedOnchain ? t("networks.verified") : t("networks.experimental")}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <p>
            <span className="text-muted-foreground">{t("networks.domain")}: </span>
            <span className="font-mono">{selected.cctpDomain}</span>
          </p>
          <p>
            <span className="text-muted-foreground">{t("networks.gas")}: </span>
            <span className="font-mono">{selected.gasSymbol}</span>
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <a className="underline" href={selected.faucetUrl} target="_blank" rel="noreferrer">
              {t("networks.faucet")}
            </a>
            <a className="underline" href={selected.explorerUrl} target="_blank" rel="noreferrer">
              {t("networks.explorer")}
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
