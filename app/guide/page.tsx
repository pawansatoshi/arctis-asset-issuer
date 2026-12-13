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
import { GUIDES } from "../guide-content";
import { PageHeader } from "../page-header";

export default function GuidePage() {
  const { locale, t } = useI18n();
  const guide = GUIDES[locale];

  return (
    <>
      <PageHeader title={guide.title} description={guide.intro} />
      <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">{guide.testnetNote}</p>
      <nav aria-label={t("guide.contents")} className="flex flex-wrap gap-2 text-sm">
        {guide.sections.map((section) => (
          <a key={section.id} href={`#${section.id}`} className="rounded-full border px-3 py-1 hover:bg-muted">
            {section.title}
          </a>
        ))}
      </nav>
      <div className="flex flex-col gap-8">
        {guide.sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-20 flex flex-col gap-3">
            <h2 className="headline text-xl">{section.title}</h2>
            {section.intro && <p className="text-muted-foreground">{section.intro}</p>}
            <ol className="flex list-decimal flex-col gap-2 pl-5">
              {section.steps.map((step) => (
                <li key={step} className="pl-1 leading-relaxed">
                  {step}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}
