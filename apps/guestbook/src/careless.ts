// A first draft of the guestbook. It works perfectly, as long as the user does
// everything right. Compare it with careful.ts.
import { signBook } from "./book.js";
import { form, messageInput, onConnect, say, showConnected, showEntries, showSigned, signButton } from "./page.js";
import { wallets, type Wallet } from "./wallets.js";

let wallet: Wallet;
let visitor = "";

onConnect(async (name) => {
  wallet = wallets[name]!;
  // If the user refuses, nothing below this runs and nobody tells them.
  visitor = await wallet.connect();
  showConnected(visitor);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  signButton.disabled = messageInput.disabled = true;
  say("Check your wallet to sign.");
  // If this fails, or never finishes, nothing below it runs.
  showSigned(await signBook(visitor, messageInput.value, wallet.signTransaction));
  signButton.disabled = messageInput.disabled = false;
  await showEntries();
});
