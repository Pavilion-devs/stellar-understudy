// Tiny apps, each with one particular habit, for checking that the grading is fair.
import type { Page } from "@playwright/test";
import { understudy, type WalletName } from "../src/index.js";
import { NotPlayed, overall, type Check, type Status } from "../src/rehearsal/result.js";
import type { Script } from "../src/rehearsal/script.js";
import { SITUATIONS } from "../src/rehearsal/situations.js";
import { Stage } from "../src/rehearsal/stage.js";
import { ORIGIN, serve } from "./page.js";

/** What a tiny app has to work with. Its code runs in the browser. */
export interface Kit {
  wallet: typeof import("@stellar/varial-sdk");
  connect: HTMLButtonElement;
  pay: HTMLButtonElement;
  say: (text: string) => void;
  /** Ask the wallet to sign a payment. */
  sign: (address: string, network?: "TESTNET" | "PUBLIC", nameAccount?: boolean) => Promise<{ signedTxXdr: string; error?: { message: string } }>;
  /** Whether this account has any XLM. */
  isFunded: (address: string) => Promise<boolean>;
  /** Hand something to Stellar, signed or not. The test answers instead of the network. */
  send: (xdr: string) => Promise<void>;
}

const script: Script = {
  url: ORIGIN,
  connect: { button: (page) => page.getByRole("button", { name: "Connect" }) },
  sign: { button: (page) => page.getByRole("button", { name: "Pay" }) },
  success: (page) => page.getByText("Payment sent"),
};

export interface Outcome {
  status: Status;
  checks: Check[];
  said: string[];
  reason?: string;
}

/** Play one situation against a tiny app, without needing the real network. */
export async function play(
  page: Page,
  situation: number,
  app: (kit: Kit) => void,
  walletName: WalletName = "freighter",
  changes: Partial<Script> = {},
): Promise<Outcome> {
  await serve(
    page,
    `<h1>Tiny app</h1><button id="connect">Connect</button><button id="pay" disabled>Pay</button><p id="status"></p>
     <script>
       const { stellar, libraries } = window;
       const wallet = libraries["varial-sdk"];
       const find = (id) => document.getElementById(id);
       (${app})({
         wallet,
         connect: find("connect"),
         pay: find("pay"),
         say: (text) => { find("status").textContent = text; },
         sign: (address, network = "TESTNET", nameAccount = true) => {
           const networkPassphrase = stellar.Networks[network];
           const xdr = new stellar.TransactionBuilder(new stellar.Account(address, "0"), { fee: "100", networkPassphrase })
             .addOperation(stellar.Operation.bumpSequence({ bumpTo: "1" })).setTimeout(60).build().toXdr();
           return wallet.signTransaction(xdr, { networkPassphrase, ...(nameAccount && { address }) });
         },
         isFunded: window.isFunded,
         send: (xdr) => fetch("/transactions", { method: "POST", body: new URLSearchParams({ tx: xdr }) }),
       });
     </script>`,
  );
  const wallet = await understudy(page, { wallet: walletName });
  const funded = new Set<string>();
  wallet.fund = async () => void funded.add(wallet.address);
  await page.exposeFunction("isFunded", (address: string) => funded.has(address));
  const stage = new Stage(page, wallet, { ...script, ...changes });
  const { funded: needsXlm, play: playOut } = SITUATIONS[situation - 1]!;
  try {
    if (needsXlm) await wallet.fund();
    await stage.open();
    await playOut(stage);
    return { status: overall(stage.checks), checks: stage.checks, said: stage.said };
  } catch (error) {
    if (!(error instanceof NotPlayed)) throw error;
    return { status: error.status, checks: stage.checks, said: stage.said, reason: error.message };
  }
}
