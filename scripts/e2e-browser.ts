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

// Drives the real app in a real headless browser, on a phone-sized screen, with an injected wallet
// that announces itself over EIP-6963 like a browser extension does. The wallet is backed by a
// disposable throwaway key (DEV_PRIVATE_KEY) and sends real transactions to Arc Testnet, so the
// launch, the wallet switch and the initial mint are genuine. It is not a physical Android or
// desktop wallet: it checks Arctis's behavior, not any particular wallet's.
//
// Needs: the app on APP_URL (default http://localhost:3000) pointed at a Supabase it may write to,
// `playwright-core` with a Chromium build, and DEV_PRIVATE_KEY funded on Arc Testnet.
//   bun scripts/e2e-browser.ts

import { mkdirSync } from "node:fs";
import { chromium, type Page } from "playwright-core";
import { createWalletClient, http, toHex, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ARC_TESTNET, ETHEREUM_SEPOLIA } from "../lib/chains";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/arctis-shots";
const key = process.env.DEV_PRIVATE_KEY as Hex | undefined;
if (!key) throw new Error("Set DEV_PRIVATE_KEY (a funded throwaway wallet)");
const account = privateKeyToAccount(key);
mkdirSync(SHOTS, { recursive: true });

// A 1x1 PNG, so the logo upload is a real image file.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

const chainsById = new Map([ARC_TESTNET, ETHEREUM_SEPOLIA].map((chain) => [chain.network.id, chain]));

// What the fake wallet knows and has been asked, so the test can assert on it.
const wallet = {
  chainId: ETHEREUM_SEPOLIA.network.id as number,
  known: new Set<number>([ETHEREUM_SEPOLIA.network.id]),
  rejectSwitch: false,
  // A real wallet answers eth_accounts with nothing until the site has been approved.
  authorized: false,
  requests: [] as string[],
  stacks: [] as string[],
  added: [] as Record<string, unknown>[],
  sent: [] as { chainId: number; to: string | null }[],
};

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

function rpcFor(chainId: number) {
  const chain = chainsById.get(chainId);
  if (!chain) throw new Error(`The test wallet has no RPC for chain ${chainId}`);
  return chain.network.rpcUrls.default.http[0];
}

async function forward(chainId: number, method: string, params: unknown[]) {
  const response = await fetch(rpcFor(chainId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = (await response.json()) as { result?: unknown; error?: { code: number; message: string } };
  if (body.error) return { __error: body.error };
  return { result: body.result };
}

async function handle(page: Page, method: string, params: unknown[] = []): Promise<{ result?: unknown; __error?: { code: number; message: string } }> {
  wallet.requests.push(method);
  const rpc = chainsById.get(wallet.chainId);
  switch (method) {
    case "eth_chainId":
      return { result: toHex(wallet.chainId) };
    case "net_version":
      return { result: String(wallet.chainId) };
    case "eth_accounts":
      return { result: wallet.authorized ? [account.address] : [] };
    case "eth_requestAccounts":
      wallet.authorized = true;
      return { result: [account.address] };
    case "personal_sign": {
      const [message] = params as [Hex];
      return { result: await account.signMessage({ message: { raw: message } }) };
    }
    case "wallet_switchEthereumChain": {
      const id = Number((params[0] as { chainId: string }).chainId);
      if (wallet.rejectSwitch) return { __error: { code: 4001, message: "User rejected the request." } };
      if (!wallet.known.has(id)) return { __error: { code: 4902, message: "Unrecognized chain ID. Try adding the chain first." } };
      wallet.chainId = id;
      await page.evaluate((hex) => (window as unknown as { __emit: (e: string, d: unknown) => void }).__emit("chainChanged", hex), toHex(id));
      return { result: null };
    }
    case "wallet_addEthereumChain": {
      const added = params[0] as { chainId: string };
      wallet.added.push(added);
      const id = Number(added.chainId);
      wallet.known.add(id);
      wallet.chainId = id;
      await page.evaluate((hex) => (window as unknown as { __emit: (e: string, d: unknown) => void }).__emit("chainChanged", hex), toHex(id));
      return { result: null };
    }
    case "eth_sendTransaction": {
      if (!rpc) throw new Error("No chain");
      const tx = params[0] as { to?: Hex; data?: Hex; value?: Hex; gas?: Hex };
      wallet.sent.push({ chainId: wallet.chainId, to: tx.to ?? null });
      const client = createWalletClient({ account, chain: rpc.network, transport: http(rpcFor(wallet.chainId)) });
      const hash = await client.sendTransaction({
        to: tx.to,
        data: tx.data,
        value: tx.value ? BigInt(tx.value) : undefined,
        gas: tx.gas ? BigInt(tx.gas) : undefined,
      });
      return { result: hash };
    }
    default:
      return forward(wallet.chainId, method, params);
  }
}

async function installWallet(page: Page) {
  await page.exposeFunction("__walletRequest", (method: string, params: unknown[], stack?: string) => {
    if (method === "wallet_switchEthereumChain") wallet.stacks.push(`${(params[0] as { chainId: string }).chainId} ${stack ?? ""}`);
    return handle(page, method, params);
  });
  await page.addInitScript(() => {
    Error.stackTraceLimit = 60;
    const listeners: Record<string, ((data: unknown) => void)[]> = {};
    const provider = {
      isMockWallet: true,
      async request({ method, params }: { method: string; params?: unknown[] }) {
        const answer = await (window as unknown as { __walletRequest: (m: string, p?: unknown[], s?: string) => Promise<{ result?: unknown; __error?: { code: number; message: string } }> }).__walletRequest(method, params, method === "wallet_switchEthereumChain" ? new Error().stack : undefined);
        if (answer.__error) throw Object.assign(new Error(answer.__error.message), { code: answer.__error.code });
        return answer.result;
      },
      on(event: string, listener: (data: unknown) => void) {
        (listeners[event] ??= []).push(listener);
      },
      removeListener(event: string, listener: (data: unknown) => void) {
        listeners[event] = (listeners[event] ?? []).filter((entry) => entry !== listener);
      },
    };
    (window as unknown as { __emit: (e: string, d: unknown) => void }).__emit = (event, data) =>
      (listeners[event] ?? []).forEach((listener) => listener(data));
    const icon =
      "data:image/svg+xml;base64," +
      btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#f6851b"/></svg>');
    const detail = Object.freeze({ info: { uuid: "mock-wallet-1", name: "Mock Wallet", icon, rdns: "io.arctis.mockwallet" }, provider });
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail }));
    window.addEventListener("eip6963:requestProvider", announce);
    announce();
  });
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
}

async function connectAndSignIn(page: Page) {
  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  const modal = page.locator("w3m-modal, appkit-modal");
  await modal.first().waitFor({ state: "attached", timeout: 20_000 });
  await page.waitForTimeout(1500);
  await shot(page, "01-wallet-picker");
  const options = await page.getByText("Mock Wallet").count();
  check("the injected wallet is found automatically in the picker", options > 0, `${options} entries`);
  check("the picker lists it once, with no duplicates", options === 1, `${options}`);
  await page.getByText("Mock Wallet").first().click();
  // After connecting, the wallet is asked for Arc, then the sign-in dialog offers the signature.
  await page.getByRole("button", { name: "Sign in" }).last().waitFor({ timeout: 30_000 });
  await shot(page, "02-sign-in");
  await page.getByRole("dialog").getByRole("button", { name: "Sign in" }).click();
  // The dialog closes once the signature is accepted and the database has issued the session.
  await page
    .waitForFunction(() => !document.querySelector('[data-slot="dialog-overlay"][data-open]'), null, { timeout: 30_000 })
    .catch(async () => {
      await shot(page, "02b-sign-in-stuck");
      throw new Error(`Sign-in did not finish: ${(await page.getByRole("dialog").innerText().catch(() => "")).slice(0, 300)}`);
    });
  await page.getByLabel("Open wallet panel").waitFor({ timeout: 30_000 });
}

// The page to photograph when something fails, so a failure shows what the user would have seen.
let failurePage: Page | null = null;

async function main() {
  // No GPU in a sandbox: software rendering is off so the headless build does not crash.
  const browser = await chromium.launch({ args: ["--disable-gpu", "--disable-software-rasterizer"] });
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  });
  const page = await context.newPage();
  failurePage = page;
  const consoleErrors: string[] = [];
  const badResponses: string[] = [];
  page.on("response", (response) => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url().replace(/\?.*$/, "").slice(0, 120)}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text().slice(0, 200));
  });
  await installWallet(page);
  await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
  if (process.env.DIAG) {
    for (let i = 0; i < 5; i += 1) {
      await page.waitForTimeout(1500);
      console.log("header:", JSON.stringify(await page.locator("header").innerText()), "requests:", wallet.requests.join(","));
    }
  }
  await page.getByRole("button", { name: "Connect wallet" }).first().waitFor({ timeout: 60_000 });
  await shot(page, "00-home-mobile");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check("the home page has no sideways scrolling on a 412px phone", !overflow);

  // 1. Connect while the wallet sits on Sepolia, which only it knows. Arc is unknown to it, so the
  //    app's switch request is answered with 4902 and must fall back to adding the network.
  await connectAndSignIn(page);
  check("connecting asked the wallet to move to Arc", wallet.requests.includes("wallet_switchEthereumChain"));
  check("an unknown network is added with wallet_addEthereumChain", wallet.requests.includes("wallet_addEthereumChain"));
  const added = wallet.added[0] as { chainId?: string; rpcUrls?: string[]; nativeCurrency?: { symbol: string; decimals: number }; chainName?: string } | undefined;
  check("the add request carries Arc's chain ID 5042002", Number(added?.chainId) === 5042002, String(added?.chainId));
  check("the add request carries Arc's RPC", added?.rpcUrls?.[0] === "https://rpc.testnet.arc.io", String(added?.rpcUrls?.[0]));
  check("the add request carries USDC with 18 decimals", added?.nativeCurrency?.symbol === "USDC" && added?.nativeCurrency?.decimals === 18);
  check("the wallet ended up on Arc", wallet.chainId === 5042002, String(wallet.chainId));

  // 2. The wallet panel.
  await page.getByLabel("Open wallet panel").click();
  await page.getByRole("dialog").getByText("Mock Wallet").waitFor();
  await page.waitForTimeout(1500);
  await shot(page, "03-wallet-panel");
  const panel = await page.getByRole("dialog").innerText();
  check("the panel names the wallet", panel.includes("Mock Wallet"));
  check("the panel shows Arc as the network", panel.includes("Arc Testnet"));
  check("the panel shows a USDC gas balance", /\d[\d,.]*\s+USDC/.test(panel), panel.match(/\d[\d,.]*\s+USDC/)?.[0] ?? "none");
  check("the panel shows the sign-in status", /signed in with this wallet/i.test(panel), panel.replace(/\s+/g, " ").slice(0, 400));
  check("the panel links to a faucet and an explorer", (await page.getByRole("dialog").getByRole("link").count()) >= 2);
  // The wallet moves to Sepolia: the warning appears and one press brings it back.
  await page.getByRole("dialog").getByLabel("Switch network").selectOption("ethereum-sepolia");
  await page.getByRole("dialog").getByText("Wrong network for launching").waitFor({ timeout: 20_000 });
  await shot(page, "04-wrong-network");
  check("a wrong-network warning shows on Sepolia", true);
  await page.getByRole("dialog").getByRole("button", { name: "Switch to Arc Testnet" }).click();
  await page.waitForFunction(() => !document.body.innerText.includes("Wrong network for launching"), null, { timeout: 20_000 });
  check("Switch to Arc Testnet works", wallet.chainId === 5042002);
  await page.keyboard.press("Escape");

  // 3. A refused switch must stop a launch before anything is saved or sent.
  wallet.chainId = ETHEREUM_SEPOLIA.network.id;
  await page.evaluate((hex) => (window as unknown as { __emit: (e: string, d: unknown) => void }).__emit("chainChanged", hex), toHex(wallet.chainId));
  wallet.rejectSwitch = true;
  const sentBefore = wallet.sent.length;
  await createAsset(page, { name: "Arctis Reject Test", symbol: "ARJ", initial: "1000", shots: false });
  await page.getByRole("button", { name: "Launch asset" }).click();
  await page.getByText("You declined the network request").waitFor({ timeout: 30_000 });
  await shot(page, "05-switch-declined");
  check("a declined switch shows a clear message", true);
  check("nothing was sent after a declined switch", wallet.sent.length === sentBefore);
  wallet.rejectSwitch = false;

  // 4. The real launch, from Sepolia, with an initial mint.
  const sentLaunchStart = wallet.sent.length;
  await page.getByRole("button", { name: "Launch asset" }).click();
  await page.getByText("Next: mint your initial supply").first().waitFor({ state: "attached", timeout: 120_000 });
  await shot(page, "07-initial-mint-step");
  const deploys = wallet.sent.slice(sentLaunchStart);
  check("the deployment was one transaction", deploys.length === 1, `${deploys.length}`);
  check("the deployment was sent on Arc, not Sepolia", deploys.every((tx) => tx.chainId === 5042002));
  check("no mint was sent before its own confirmation", deploys.length === 1);
  await page.getByRole("dialog").getByText("Review").first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  // The mint review opened by itself. Confirm it in the wallet now.
  await page.getByRole("button", { name: /Sign and mint/ }).waitFor({ timeout: 30_000 });
  const mintReview = await page.getByRole("dialog").last().innerText();
  check("the mint review shows the intended quantity", /1,000 ARJ/.test(mintReview), mintReview.match(/[\d,]+ ARJ/)?.[0] ?? "none");
  check("the mint review shows supply before and after", mintReview.includes("Current supply") && mintReview.includes("Supply after this mint"));
  check("the mint review says no maximum supply is set", mintReview.includes("None set"));
  await shot(page, "08-mint-review");
  const beforeMint = wallet.sent.length;
  await page.getByRole("button", { name: /Sign and mint/ }).click();
  await page.waitForFunction(() => document.body.innerText.includes("Minted") || document.body.innerText.includes("minted"), null, { timeout: 120_000 });
  await shot(page, "09-minted");
  const mints = wallet.sent.slice(beforeMint);
  check("the mint was exactly one separate transaction on Arc", mints.length === 1 && mints[0].chainId === 5042002);

  // 5. Reload between deploy and mint: the choice is still there and nothing is sent by itself.
  // The mint review sits on top of the launch dialog, so closing both takes two presses.
  for (let press = 0; press < 3; press += 1) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
  }
  await createAsset(page, { name: "Arctis Recovery Test", symbol: "ARR", initial: "100000", shots: false });
  const beforeRecovery = wallet.sent.length;
  await page.getByRole("button", { name: "Launch asset" }).click();
  await page.getByRole("button", { name: /Sign and mint/ }).waitFor({ timeout: 120_000 });
  check("the second launch deployed once", wallet.sent.length - beforeRecovery === 1, `${wallet.sent.length - beforeRecovery}`);
  const assetPath = await page.evaluate(() => document.querySelector<HTMLAnchorElement>('a[href^="/assets/"]')?.getAttribute("href") ?? "");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(500);
  await page.goto(`${APP_URL}${assetPath}`, { waitUntil: "domcontentloaded" });
  await page.getByText("Next: mint your initial supply").first().waitFor({ timeout: 60_000 });
  await shot(page, "10-recovered-after-reload");
  check("after a reload the pending initial mint is still offered", true, assetPath);
  check("a reload sent nothing", wallet.sent.length - beforeRecovery === 1);
  await page.getByRole("button", { name: "Review and mint" }).click();
  await page.getByRole("button", { name: /Sign and mint/ }).click();
  // The mint is sent by the wallet, so the wait is for the transaction itself, not for any text.
  const resumeDeadline = Date.now() + 90_000;
  while (wallet.sent.length - beforeRecovery < 2 && Date.now() < resumeDeadline) await page.waitForTimeout(500);
  await page.waitForTimeout(2000);
  await shot(page, "10b-after-resume-click");
  if (wallet.sent.length - beforeRecovery < 2) {
    console.error("Resume dialog text:", (await page.getByRole("dialog").last().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 700));
  }
  await page.waitForFunction(() => document.body.innerText.toLowerCase().includes("minted"), null, { timeout: 60_000 }).catch(() => undefined);
  check("resuming sent exactly one mint", wallet.sent.length - beforeRecovery === 2, `${wallet.sent.length - beforeRecovery}`);
  await page.keyboard.press("Escape");
  await page.reload({ waitUntil: "domcontentloaded" });
  // A mint the page had not yet recorded is checked against the chain, which takes a moment.
  await page
    .waitForFunction(() => !document.body.innerText.includes("Next: mint your initial supply"), null, { timeout: 45_000 })
    .catch(() => undefined);
  await page.waitForTimeout(1500);
  check("once minted, the prompt is gone and nothing more is sent", (await page.getByText("Next: mint your initial supply").count()) === 0 && wallet.sent.length - beforeRecovery === 2);

  // 6. The guide, in Hindi, on desktop.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${APP_URL}/guide`, { waitUntil: "domcontentloaded" });
  await page.getByText("How to use Arctis").first().waitFor({ timeout: 30_000 });
  await shot(page, "11-guide-desktop");
  await page.getByRole("button", { name: /हिं|HI|हिन्दी/ }).first().click().catch(() => undefined);

  const relevant = consoleErrors.filter((text) => !/favicon|Download the React DevTools|lit.dev|Failed to load resource.*(404|401)|launch failed.*declined the network request/i.test(text));
  check("no unexpected console errors", relevant.length === 0, relevant.slice(0, 3).join(" | "));
  console.log("HTTP responses with an error status:", badResponses.length ? [...new Set(badResponses)].join(" ; ") : "none");
  await browser.close();
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  console.log("sent transactions:", JSON.stringify(wallet.sent));
  process.exit(failures === 0 ? 0 : 1);
}

type Draft = { name: string; symbol: string; initial: string; shots: boolean };

async function createAsset(page: Page, draft: Draft) {
  await page.getByRole("button", { name: "Create asset" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(draft.name);
  await dialog.getByLabel("Symbol").fill(draft.symbol);
  await dialog.getByLabel("Description").fill("A browser test token on Arc Testnet.");
  await dialog.locator('input[type="file"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await dialog.getByLabel("Decimals").fill("18");
  await dialog.getByText("Mint an initial quantity after launch").click();
  await dialog.getByLabel(/Initial quantity/).fill(draft.initial);
  if (draft.shots) await shot(page, "06-create-form");
  await dialog.getByRole("button", { name: "Review" }).click();
  await dialog.getByRole("button", { name: "Launch asset" }).waitFor({ timeout: 30_000 });
}

main().catch(async (error) => {
  console.error(String(error).slice(0, 600));
  if (failurePage) {
    await shot(failurePage, "99-failure").catch(() => undefined);
    for (const stack of wallet.stacks) console.error("switch stack:", stack.split("\n").slice(0, 40).map((l) => l.replace(/https?:\/\/[^/]+/g, "").trim()).join(" | ").slice(0, 4000));
    console.error("Wallet requests (last 30):", wallet.requests.slice(-30).join(" "));
    console.error("Page text at failure:", (await failurePage.locator("body").innerText().catch(() => "")).slice(0, 700));
  }
  process.exit(1);
});
