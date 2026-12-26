import type { BrowserContext, Frame, Page } from "@playwright/test";
import { StandIn, type StandInOptions } from "./stand-in.js";
import type { WalletAdapter } from "./wallets/adapter.js";
import { freighter } from "./wallets/freighter.js";
import { lobstr } from "./wallets/lobstr.js";
import { metamask } from "./wallets/metamask.js";

export type WalletName = "freighter" | "varial" | "metamask" | "lobstr";

/** Freighter was renamed Varial in October 2026, so both names bring the same wallet. */
export const WALLETS: Record<WalletName, WalletAdapter> = {
  freighter,
  varial: { ...freighter, name: "Varial" },
  metamask,
  lobstr,
};

export interface UnderstudyOptions extends StandInOptions {
  /** Which wallet to play. Default: `freighter`. */
  wallet?: WalletName;
}

const BRIDGE = "__understudy";

/**
 * Put a stand-in wallet in the browser. Call it before `page.goto`, so the
 * wallet is already there when the app looks for one.
 *
 * ```ts
 * const wallet = await understudy(page);
 * await wallet.fund();
 * await page.goto("/");
 * ```
 */
export async function understudy(
  target: Page | BrowserContext,
  { wallet: name = "freighter", ...options }: UnderstudyOptions = {},
): Promise<StandIn> {
  const { page, networks, speakFor } = WALLETS[name];
  const wallet = new StandIn(options, networks);
  let voice = speakFor(wallet);
  const listeners = new Set<Frame>();

  await target.exposeBinding(BRIDGE, ({ frame }, request: unknown) => {
    listeners.add(frame);
    return voice.answer(request, originOf(frame));
  });
  await target.addInitScript(page, BRIDGE);

  wallet.onSwitch = () => {
    for (const frame of listeners) {
      const news = voice.announceSwitch?.(originOf(frame));
      if (!news) continue;
      frame
        .evaluate((message) => window.postMessage(message, window.location.origin), news)
        .catch(() => listeners.delete(frame)); // the page has closed
    }
  };
  wallet.onForget = () => {
    voice = speakFor(wallet); // it is the voice that remembers the sites
  };
  return wallet;
}

const originOf = (frame: Frame) => new URL(frame.url()).origin;
