// The parts of the page that both versions of the app share.
import { latestEntries } from "./book.js";

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const connectButtons = find("#connect");
export const form = find<HTMLFormElement>("#sign");
export const messageInput = find<HTMLInputElement>("#message");
export const signButton = find<HTMLButtonElement>("#sign button[type=submit]");
export const cancelButton = find<HTMLButtonElement>("#cancel");
const accountLabel = find("#account");
const status = find("#status");
const entryList = find<HTMLUListElement>("#entries");

const shorten = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

/** Tells which wallet the user picked. */
export function onConnect(connect: (wallet: string) => Promise<void>): void {
  for (const button of connectButtons.querySelectorAll("button")) {
    button.addEventListener("click", () => connect(button.value));
  }
}

export function say(...content: (string | Node)[]): void {
  status.replaceChildren(...content);
}

export function link(text: string, href: string): HTMLAnchorElement {
  return Object.assign(document.createElement("a"), { textContent: text, href });
}

export function showConnected(address: string): void {
  accountLabel.textContent = shorten(address);
  accountLabel.title = address;
  accountLabel.hidden = false;
  connectButtons.hidden = true;
  signButton.disabled = false;
}

export function showDisconnected(): void {
  accountLabel.hidden = true;
  connectButtons.hidden = false;
  signButton.disabled = true;
}

export function showSigned(hash: string): void {
  say("Signed. ", link("See the transaction", `https://stellar.expert/explorer/testnet/tx/${hash}`));
  form.reset();
}

export async function showEntries(): Promise<void> {
  const entries = await latestEntries();
  entryList.replaceChildren(
    ...entries.map((entry) => {
      const item = document.createElement("li");
      item.textContent = `${entry.message} (${shorten(entry.visitor)})`;
      return item;
    }),
  );
}
