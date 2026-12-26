import type { Locator, Page } from "@playwright/test";
import type { StandIn } from "../stand-in.js";
import type { WalletName } from "../understudy.js";

/** Tells a rehearsal which buttons to press in your app. */
export interface Script {
  /** The page to open, relative to Playwright's `baseURL`. Default: `/`. */
  url?: string;
  /** How a user connects their wallet. */
  connect: Part;
  /** How a user reaches the point where the wallet is asked to sign. */
  sign: Part;
  /** Something that shows only once your app believes the transaction worked. */
  success: (page: Page) => Locator;
  /** The way out while your app waits for the wallet. Default: a button named Cancel, Back, Close or similar. */
  cancel?: (page: Page) => Locator;
  /** The words your app uses, if they are not English or the defaults miss them. */
  words?: Partial<Words>;
  /** Which wallet to play. Default: `freighter`. */
  wallet?: WalletName;
}

export interface Part {
  /** The button to press. The rehearsal also checks that it can be used again after something goes wrong. */
  button: (page: Page) => Locator;
  /** Everything the user does, when it takes more than pressing the button. `wallet.address` is their account. */
  steps?: (page: Page, wallet: StandIn) => Promise<void>;
}

/** What a message has to mention for the report card to count it as an explanation. */
export interface Words {
  refused: RegExp;
  wrongNetwork: RegExp;
  emptyAccount: RegExp;
  switchedAccount: RegExp;
}

export const ENGLISH: Words = {
  refused: /reject|declin|denied|cancel|refus|did(n.t| not)|was(n.t| not)|not (signed|sent|connected|approved)/i,
  wrongNetwork: /network|test ?net|main ?net/i,
  emptyAccount: /\bXLM\b|\blumens?\b|\b(un)?fund(s|ed|ing)?\b|\bbalance\b|\bfaucet\b|\bfriendbot\b/i,
  switchedAccount: /switch|reconnect|connect|different account|account (has )?changed/i,
};

export const WAYS_OUT = /^(ok|okay|got it|cancel|go back|back|close|stop|dismiss|start over|try again|retry|never ?mind)\b|^[x×✕✖]$/i;
