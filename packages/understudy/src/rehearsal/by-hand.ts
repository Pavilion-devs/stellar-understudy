import type { Page } from "@playwright/test";
import type { NetworkName } from "../networks.js";
import type { Question, StandIn, WalletCall } from "../stand-in.js";
import { pause } from "./watch.js";

/** Holds the address where the dashboard takes news and hands out orders, when a person plays the wallet. */
export const HAND = "UNDERSTUDY_HAND";

/** What the person holding the wallet sees. */
export interface InHand {
  address: string;
  network: NetworkName;
  networks: readonly NetworkName[];
  /** Whether the account has test XLM. */
  funded: "no" | "asking" | "yes";
  waiting: Question[];
  calls: WalletCall[];
}

/** What they can do with it. */
export type Order = { do: "approve" | "refuse"; question: Question } | { do: "switchAccount" | "switchNetwork" | "fund" };

/** How often the dashboard is asked for orders, in milliseconds. A person can't tell this from at once. */
const OFTEN = 200;

const EMPTY_ACCOUNT = 6;
const WRONG_NETWORK = 4;

/** Open the app and let a person answer for the wallet, until they close the window. */
export async function playByHand(page: Page, wallet: StandIn, url: string, situation: number, door: string): Promise<void> {
  let funded: InHand["funded"] = "no";
  const fund = async () => {
    const { address } = wallet;
    funded = "asking";
    const worked = await wallet.fund().then(() => true, () => false);
    if (wallet.address === address) funded = worked ? "yes" : "no";
  };
  const obey = (order: Order) => {
    if ("question" in order) {
      wallet[order.do](order.question);
      wallet.ignore(order.question); // the next question is the person's to answer again
      return;
    }
    if (order.do === "switchNetwork") return wallet.switchNetwork(otherNetwork(wallet));
    if (order.do === "switchAccount") wallet.switchAccount();
    void fund();
  };

  wallet.ignore("connect");
  wallet.ignore("sign");
  if (situation === WRONG_NETWORK && nameOf(wallet) === "testnet") wallet.switchNetwork("mainnet");
  if (situation !== EMPTY_ACCOUNT) await fund(); // or a quick person would find an empty account
  await page.goto(url);

  while (!page.isClosed()) {
    const { address, networks, waiting, calls } = wallet;
    const news: InHand = { address, network: nameOf(wallet), networks, funded, waiting, calls };
    const response = await fetch(door, { method: "POST", body: JSON.stringify(news) }).catch(() => undefined);
    if (!response?.ok) return; // the dashboard has gone, or has moved on
    for (const order of (await response.json()) as Order[]) obey(order);
    await pause(OFTEN);
  }
}

const nameOf = (wallet: StandIn): NetworkName => (wallet.network.code === "TESTNET" ? "testnet" : "mainnet");
const otherNetwork = (wallet: StandIn) => wallet.networks.find((name) => name !== nameOf(wallet)) ?? nameOf(wallet);
