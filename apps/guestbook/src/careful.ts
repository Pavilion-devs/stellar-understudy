// The guestbook, ready for real users: they refuse, use the wrong network, walk
// away, arrive with an empty account and change their mind. Compare it with careless.ts.
import { Networks, contract } from "@stellar/stellar-sdk";
import { accountExists, signBook } from "./book.js";
import {
  cancelButton,
  form,
  link,
  messageInput,
  onConnect,
  say,
  showConnected,
  showDisconnected,
  showEntries,
  showSigned,
  signButton,
} from "./page.js";
import { wallets, type Wallet } from "./wallets.js";

const FAUCET = "https://lab.stellar.org/account/fund";
const WRONG_NETWORK =
  "This guestbook is on Stellar's test network and your wallet is on another one. Change its network, or use another wallet.";

class Cancelled extends Error {}

let wallet: Wallet;
let visitor = "";

onConnect(async (name) => {
  const chosen = wallets[name]!;
  say("Check your wallet to connect.");
  try {
    // The user may ignore one wallet and pick another, so keep these two together.
    [visitor, wallet] = [await chosen.connect(), chosen];
    showConnected(visitor);
    say((await isOnAnotherNetwork()) ? WRONG_NETWORK : "");
  } catch {
    say("Your wallet was not connected. You can try again.");
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  signButton.disabled = true;
  try {
    if (await switchedAccount()) return;
    if (await isOnAnotherNetwork()) {
      // Asked anyway, the wallet would refuse and report that the user did.
      say(WRONG_NETWORK);
    } else if (!(await accountExists(visitor))) {
      say("This account is new and has no XLM yet. ", link("Get free test XLM", FAUCET), ", then sign again.");
    } else {
      say("Check your wallet to sign.");
      showSigned(await signBook(visitor, messageInput.value, signUnlessCancelled));
      await showEntries();
    }
  } catch (error) {
    say(explain(error));
  } finally {
    signButton.disabled = !visitor;
  }
});

// Most wallets don't tell the page when their user changes account, so keep looking.
setInterval(() => visitor && switchedAccount().catch(() => undefined), 3_000);

/** Catch up when the user has changed account in the wallet. Returns whether they had. */
async function switchedAccount(): Promise<boolean> {
  const address = await wallet.account();
  if (address === visitor) return false;
  visitor = address;
  if (address) {
    showConnected(address);
    say("You switched account. Sign again to use this one.");
  } else {
    // The wallet hides an account until the user connects it.
    showDisconnected();
    say("You switched to another account. Connect again to use it.");
  }
  return true;
}

/** Not every wallet tells. Those get the benefit of the doubt. */
async function isOnAnotherNetwork(): Promise<boolean> {
  const network = await wallet.network();
  return network !== undefined && network !== Networks.TESTNET;
}

/** Ask the wallet to sign, but let the user stop waiting for it. A late signature is then thrown away. */
const signUnlessCancelled: contract.SignTransaction = async (xdr, options) => {
  const cancelled = new Promise<never>((_, reject) => {
    cancelButton.onclick = () => reject(new Cancelled());
  });
  cancelButton.hidden = false;
  try {
    return await Promise.race([wallet.signTransaction(xdr, options), cancelled]);
  } finally {
    cancelButton.hidden = true;
  }
};

function explain(error: unknown): string {
  if (error instanceof Cancelled) return "Cancelled. Nothing was signed.";
  if (error instanceof contract.AssembledTransaction.Errors.UserRejected) {
    return "You declined in your wallet, so nothing was signed. You can try again.";
  }
  return `That didn't work: ${error instanceof Error ? error.message : String(error)}`;
}
