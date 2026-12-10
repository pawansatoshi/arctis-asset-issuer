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

import { afterEach, describe, expect, it, vi } from "vitest";
import { describeError } from "./format";
import { atStage, LaunchStageError, sanitizedDiagnostic } from "./launch-stage";

afterEach(() => vi.restoreAllMocks());

describe("atStage", () => {
  it("returns what the step returns", async () => {
    expect(await atStage("save-asset", async () => 7)).toBe(7);
  });

  it("tags a failure with its stage and keeps the plain-language reason", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = await atStage("upload-image", async () => {
      throw new TypeError("Failed to fetch");
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(LaunchStageError);
    expect((failure as LaunchStageError).stage).toBe("upload-image");
    // The user sees which step failed and still gets the "couldn't reach the server" wording.
    expect(describeError(failure)).toContain("Uploading the logo failed (upload-image)");
    expect(describeError(failure)).toContain("Couldn't reach the server");
  });

  it("keeps the first stage when a tagged error passes through another step", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const inner = await atStage("upload-image", async () => {
      throw new Error("boom");
    }).catch((error: unknown) => error);
    const outer = await atStage("save-asset", async () => {
      throw inner;
    }).catch((error: unknown) => error);
    expect((outer as LaunchStageError).stage).toBe("upload-image");
  });

  it("logs a sanitized record, never the raw error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await atStage("save-asset", async () => {
      throw new Error("POST https://x.supabase.co/rest/v1/assets?apikey=abc failed for 0x1111111111111111111111111111111111111111");
    }).catch(() => {});
    const logged = String(log.mock.calls[0]?.[1]);
    expect(logged).toContain('"stage":"save-asset"');
    expect(logged).not.toContain("supabase.co");
    expect(logged).not.toContain("0x1111");
  });
});

describe("sanitizedDiagnostic", () => {
  it("keeps the status of a storage error and removes urls, hex and long tokens", () => {
    const record = sanitizedDiagnostic("upload-image", {
      name: "StorageApiError",
      statusCode: 413,
      message: `Payload too large at https://a.b/c?token=${"a".repeat(40)} ${"B".repeat(40)} 0xdeadbeefdeadbeef`,
    });
    expect(record).toMatchObject({ stage: "upload-image", kind: "StorageApiError", status: "413" });
    expect(record.message).toBe("Payload too large at [url] [token] [hex]");
  });

  it("copes with values that are not errors", () => {
    expect(sanitizedDiagnostic("refresh", "plain text")).toMatchObject({ kind: "string", status: null, message: "plain text" });
  });
});
