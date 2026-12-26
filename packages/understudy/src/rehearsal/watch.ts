import type { Page, Request } from "@playwright/test";

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Try something repeatedly until it gives an answer or the time is up. */
export async function until<T>(ms: number, attempt: () => Promise<T | undefined | false>): Promise<T | undefined> {
  const deadline = Date.now() + ms;
  for (;;) {
    const answer = await attempt();
    if (answer) return answer;
    if (Date.now() >= deadline) return undefined;
    await pause(200);
  }
}

/** Notices what a user sitting at the page would, and what the page sends to Stellar. */
export class Watch {
  readonly crashes: string[] = [];
  readonly sent: string[] = [];
  readonly #dialogs: string[] = [];

  constructor(readonly page: Page) {
    page.on("pageerror", (error) => {
      // Browsers raise this one for harmless layout work.
      if (!error.message.includes("ResizeObserver loop")) this.crashes.push(inPlainText(error.message));
    });
    page.on("crash", () => this.crashes.push("The browser tab itself crashed."));
    page.on("request", (request) => {
      if (sendsTransaction(request)) this.sent.push(request.url());
    });
    page.on("dialog", async (dialog) => {
      this.#dialogs.push(dialog.message());
      await dialog.accept().catch(() => undefined);
    });
  }

  /** Start afresh, for the next person who opens the page. */
  forget(): void {
    this.crashes.length = 0;
    this.sent.length = 0;
    this.#dialogs.length = 0;
  }

  /** Every line of text the user can see, including inside web components and pop-up alerts. */
  async lines(): Promise<string[]> {
    const text = await this.page
      .evaluate(() => {
        const seen: string[] = [document.body.innerText];
        const enter = (root: ParentNode) => {
          for (const element of root.querySelectorAll("*")) {
            if (!element.shadowRoot) continue;
            for (const child of element.shadowRoot.children) seen.push((child as HTMLElement).innerText ?? "");
            enter(element.shadowRoot);
          }
        };
        enter(document);
        return seen.join("\n");
      })
      .catch(() => ""); // the page is between two addresses
    return [...text.split("\n"), ...this.#dialogs].map((line) => line.trim()).filter((line) => /\p{L}/u.test(line));
  }

  /** Every line of text that shows at any moment while something else happens. */
  async during(action: () => Promise<void>): Promise<Set<string>> {
    const shown = new Set<string>();
    let busy = true;
    const watching = (async () => {
      while (busy) {
        for (const line of await this.lines()) shown.add(line);
        await pause(100);
      }
      for (const line of await this.lines()) shown.add(line);
    })();
    try {
      await action();
    } finally {
      busy = false;
      await watching;
    }
    return shown;
  }

  /** Wait until the page has finished loading and its text has stopped changing. */
  async settle(): Promise<void> {
    await this.page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined);
    let before = "";
    let since = Date.now();
    await until(10_000, async () => {
      const now = (await this.lines()).map(gist).join("\n");
      if (now !== before) [before, since] = [now, Date.now()];
      return Date.now() - since >= 1_000;
    });
  }
}

const ACCOUNT = /\b[GCM][A-Z2-7]{2,}(?:\.{2,4}|…|\*+)[A-Z2-7]{3,}\b|\b[GCM][A-Z2-7]{55}\b/g;

/**
 * What a line of text says, whoever is looking at it and whenever. Prices and clocks change by
 * themselves, and every user has their own account, so a line that differs only in those is not news.
 */
export const gist = (line: string) => line.replace(ACCOUNT, "@").replace(/\d+/g, "0");

/** Whether a line of text shows this account, in full or shortened like `GABC…WXYZ`. */
export function showsAccount(line: string, address: string): boolean {
  const shortened = new RegExp(`${address.slice(0, 3)}[A-Z2-7]*[^A-Z2-7]{0,5}[A-Z2-7]*${address.slice(-3)}`);
  return shortened.test(line);
}

/** Published React apps replace each error message with a number and a link. */
function inPlainText(error: string): string {
  const [, number, link] = /^Minified React error #(\d+); visit (\S+)/.exec(error) ?? [];
  if (!number || !link) return error;
  // The one that apps run into when they show a wallet's error object as if it were text.
  const found = number === "31" && new URL(link).searchParams.get("args[]");
  return found ? `Objects are not valid as a React child (found: ${found})` : `React error #${number}`;
}

function sendsTransaction(request: Request): boolean {
  if (request.method() !== "POST") return false;
  const body = request.postData() ?? "";
  const throughRpc = /"method"\s*:\s*"sendTransaction"/.test(body);
  const throughHorizon = /\/transactions(_async)?\/?$/.test(new URL(request.url()).pathname) && body.includes("tx=");
  return throughRpc || throughHorizon;
}
