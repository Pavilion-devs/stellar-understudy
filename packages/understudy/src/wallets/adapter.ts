import type { NetworkName } from "../networks.js";
import type { StandIn } from "../stand-in.js";

/** A message from the wallet. `undefined` means it stays silent. */
export type Reply = Record<string, unknown> | undefined;

/** Teaches the shared stand-in to speak like one particular wallet. */
export interface WalletAdapter {
  /** What its users call it. */
  name: string;
  /** The networks it can be set to, the usual one first. */
  networks: readonly [NetworkName, ...NetworkName[]];
  /** The situations of a rehearsal that can't happen with this wallet, by number, and why. */
  notPlayed?: Readonly<Record<number, string>>;
  /** What it tells an app when its user says no, word for word. */
  refusal: string;
  /** What the reader of a report card should know about this stand-in. */
  note?: string;
  /**
   * Runs inside the web page before the app does. It passes requests to the test
   * process through the function named `bridge`. It is sent to the browser as
   * text, so write it as an arrow function (`page() {}` is not valid on its own)
   * and do not use anything defined outside its body.
   */
  page: (bridge: string) => void;
  /** Runs in the test process, once for every stand-in. */
  speakFor: (wallet: StandIn) => Voice;
}

export interface Voice {
  /** Answer one request, once the wallet's user has decided. */
  answer: (request: unknown, origin: string) => Promise<Reply>;
  /** The message a wallet posts to an open page by itself when its user changes account. */
  announceSwitch?: (origin: string) => Reply;
}
