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

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { DEFAULT_RATE_LIMIT_WHOLE_TOKENS } from "@/lib/cctp/config";
import { formatTokenAmount } from "@/lib/format";
import { checkInitialQuantity, presetsFor, type InitialMintMode, type QuantityProblem } from "@/lib/initial-mint";
import { useI18n } from "./i18n";
import { fill } from "./i18n-labels";

export type InitialMintValue = { mode: InitialMintMode; quantity: string };

type InitialMintFieldsProps = {
  value: InitialMintValue;
  // The token's decimals as the form holds them. Null while that field isn't a valid number yet.
  decimals: number | null;
  symbol: string;
  showErrors: boolean;
  onChange: (value: InitialMintValue) => void;
};

const PROBLEM_KEYS = {
  empty: "mint0.err.empty",
  invalid: "mint0.err.invalid",
  tooManyDecimals: "mint0.err.tooManyDecimals",
  zero: "mint0.err.zero",
  tooLarge: "mint0.err.tooLarge",
} as const satisfies Record<QuantityProblem, string>;

// The wizard's first-mint choice: zero supply, or a quantity to mint right after the launch. The
// quantity is checked in whole base units, so what is typed is exactly what would be minted.
export function InitialMintFields({ value, decimals, symbol, showErrors, onChange }: InitialMintFieldsProps) {
  const { t } = useI18n();
  const shownSymbol = symbol || "TOKEN";
  const check = decimals === null ? null : checkInitialQuantity(value.quantity, decimals);
  const problem = value.mode === "initial" && check && !check.ok ? check.problem : null;
  // Said only once there's something to say: an untouched field is not yet an error.
  const showProblem = problem !== null && (showErrors || (problem !== "empty" && value.quantity !== ""));

  return (
    <FieldSet>
      <FieldLegend>{t("mint0.legend")}</FieldLegend>
      <RadioGroup
        value={value.mode}
        onValueChange={(mode) => {
          if (mode === "zero" || mode === "initial") onChange({ ...value, mode });
        }}
        className="grid gap-3"
      >
        <FieldLabel htmlFor="mint-mode-zero">
          <Field orientation="horizontal">
            <RadioGroupItem id="mint-mode-zero" value="zero" />
            <FieldContent>
              <FieldTitle>{t("mint0.zeroTitle")}</FieldTitle>
              <FieldDescription>{t("mint0.zeroDesc")}</FieldDescription>
            </FieldContent>
          </Field>
        </FieldLabel>
        <FieldLabel htmlFor="mint-mode-initial">
          <Field orientation="horizontal">
            <RadioGroupItem id="mint-mode-initial" value="initial" />
            <FieldContent>
              <FieldTitle>{t("mint0.initialTitle")}</FieldTitle>
              <FieldDescription>{t("mint0.initialDesc")}</FieldDescription>
            </FieldContent>
          </Field>
        </FieldLabel>
      </RadioGroup>

      {value.mode === "initial" && (
        <div className="flex flex-col gap-3">
          <Field data-invalid={showProblem}>
            <FieldLabel htmlFor="mint-quantity">{fill(t("mint0.quantity"), { symbol: shownSymbol })}</FieldLabel>
            <Input
              id="mint-quantity"
              inputMode="decimal"
              autoComplete="off"
              placeholder={t("mint0.quantityPlaceholder")}
              value={value.quantity}
              aria-invalid={showProblem}
              onChange={(event) => onChange({ ...value, quantity: event.target.value })}
            />
            {check?.ok && decimals !== null && (
              <FieldDescription className="break-all">
                {fill(t("mint0.preview"), {
                  amount: formatTokenAmount(check.amount, decimals),
                  symbol: shownSymbol,
                  units: check.amount.toString(),
                })}
              </FieldDescription>
            )}
            {showProblem && problem && (
              <FieldError>{fill(t(PROBLEM_KEYS[problem]), { decimals: decimals ?? 0 })}</FieldError>
            )}
          </Field>

          <div className="flex flex-col gap-2">
            <span className="text-sm text-muted-foreground">{t("mint0.presets")}</span>
            <div className="flex flex-wrap gap-2">
              {decimals !== null &&
                presetsFor(decimals).map((preset) => (
                  <Button
                    key={preset.whole}
                    type="button"
                    size="sm"
                    variant={check?.ok && check.amount === preset.amount ? "default" : "outline"}
                    disabled={!preset.allowed}
                    title={preset.allowed ? undefined : fill(t("mint0.presetTooLarge"), { decimals })}
                    onClick={() => onChange({ ...value, quantity: String(preset.whole) })}
                  >
                    {preset.whole.toLocaleString("en-US")}
                  </Button>
                ))}
            </div>
          </div>
        </div>
      )}

      <FieldDescription>
        {fill(t("mint0.notice"), { limit: DEFAULT_RATE_LIMIT_WHOLE_TOKENS.toLocaleString("en-US") })}
      </FieldDescription>
    </FieldSet>
  );
}
