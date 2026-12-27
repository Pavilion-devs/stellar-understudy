import { test } from "@playwright/test";
import { NETWORKS } from "../networks.js";
import { WALLETS, understudy } from "../understudy.js";
import { HAND, playByHand } from "./by-hand.js";
import { toCallerOf } from "./caller.js";
import { ANNOTATION, NotPlayed, RESULT_ATTACHMENT, SCREENSHOT_ATTACHMENT, TAG, orSkip, overall, readable, type Billing, type Result } from "./result.js";
import type { Script } from "./script.js";
import { SITUATIONS } from "./situations.js";
import { Stage } from "./stage.js";
import { tellStory } from "./story.js";

/**
 * Play the seven situations against your app, each as its own Playwright test.
 * The script says which buttons to press. Call it once for every wallet your app
 * works with.
 *
 * ```ts
 * rehearse("My app", {
 *   connect: { button: (page) => page.getByRole("button", { name: "Connect wallet" }) },
 *   sign: { button: (page) => page.getByRole("button", { name: "Pay" }) },
 *   success: (page) => page.getByText("Payment sent"),
 * });
 * ```
 */
export function rehearse(app: string, script: Script): void {
  const { wallet: walletName = "freighter" } = script;
  const { name, note, notPlayed, refusal } = WALLETS[walletName];
  const moved = toCallerOf(rehearse);

  moved(test.describe)(`${app} with ${name}`, () => {
    for (const { number, title, about, helps, funded, play } of SITUATIONS) {
      const billing: Billing = { app, wallet: name, number, title, about, helps, ...(note && { note }), ...(notPlayed?.[number] && { notPlayed: notPlayed[number] }) };
      const annotation = { type: ANNOTATION, description: JSON.stringify(billing) };

      moved(test)(`${number}. ${title}`, { annotation, tag: TAG }, async ({ page }, testInfo) => {
        const wallet = await understudy(page, { wallet: walletName });
        const door = process.env[HAND];
        if (door) {
          test.setTimeout(0); // it ends when the person closes the window
          return playByHand(page, wallet, script.url ?? "/", number, door);
        }

        test.setTimeout(180_000);
        const stage = new Stage(page, wallet, script);
        const result: Result = { status: "error", checks: stage.checks, said: [] };

        try {
          if (notPlayed?.[number]) throw new NotPlayed("skipped", notPlayed[number]);
          await orSkip(requireTestNetwork());
          await Promise.all([funded ? orSkip(wallet.fund()) : undefined, stage.open()]);
          const hash = await play(stage);
          result.status = overall(stage.checks);
          if (hash) result.transaction = `https://stellar.expert/explorer/testnet/tx/${hash}`;
          result.story = tellStory(number, name, refusal, stage);
        } catch (error) {
          result.reason = readable(error);
          if (error instanceof NotPlayed) result.status = error.status;
        }

        result.said = stage.said;
        const opened = page.url() !== "about:blank";
        if (opened) result.page = page.url();
        const screenshot = stage.screenshot ?? (opened ? await page.screenshot().catch(() => undefined) : undefined);
        await testInfo.attach(RESULT_ATTACHMENT, { body: JSON.stringify(result), contentType: "application/json" });
        if (screenshot) await testInfo.attach(SCREENSHOT_ATTACHMENT, { body: screenshot, contentType: "image/png" });

        if (result.status === "skipped") testInfo.skip(true, result.reason);
        if (result.status === "error") throw plainError(`This situation could not be played. ${result.reason}`);
        const failures = stage.checks.filter((check) => check.grade === "fail").map((check) => check.text);
        if (failures.length > 0) throw plainError(failures.join("\n"));
      });
    }
  });
}

/** The problem is in the app, so a stack trace through this file would only distract. */
function plainError(message: string): Error {
  const error = new Error(message);
  error.stack = `Error: ${message}`;
  return error;
}

async function requireTestNetwork(): Promise<void> {
  const response = await fetch(NETWORKS.testnet.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getHealth" }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}
