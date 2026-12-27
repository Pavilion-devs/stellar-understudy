import type { Locator, Page } from "@playwright/test";
import type { Question, StandIn, WalletCall } from "../stand-in.js";
import { NotPlayed, type Check, type Grade } from "./result.js";
import { NETWORKS } from "../networks.js";
import { ENGLISH, WAYS_OUT, type Script, type Words } from "./script.js";
import { Watch, gist, pause, showsAccount, until } from "./watch.js";

/** How long a real person would reasonably wait, in milliseconds. */
const PATIENCE = {
  /** For the app to put a question to the wallet, which can take a few trips to the network. */
  toBeAsked: 30_000,
  /** For the app to react after the wallet has answered. */
  forReaction: 8_000,
  /** For a button to become usable again. */
  forButton: 5_000,
  /** For anything else the script does, so that a mistake in it is reported and not waited for. */
  forStep: 15_000,
};

/** How long a message has to stay on the page for anybody to read it, in milliseconds. */
const READABLE = 1_000;

/** All that browsers say when a script loader gives up on a file. */
const FILE_DID_NOT_LOAD = "Event";

const UNREADABLE = /\[object \w+\]|^(undefined|null|NaN)$/;

/** One app, one wallet and one page, with everything a situation needs to play itself out. */
export class Stage {
  readonly checks: Check[] = [];
  /** New text the page has shown, in the order it appeared. */
  said: string[] = [];
  screenshot: Buffer | undefined;
  readonly words: Words;
  readonly watch: Watch;
  /** What went wrong in steps that have never worked, which may be the script's own fault. */
  scriptProblem: Error | undefined;
  /** What the buttons the user pressed are called. */
  readonly pressed = new Map<Question, string>();
  #worked = new Set<Question>();
  #known = new Set<string>();
  /** Errors the page has by itself, before its user does anything. The wallet has no part in those. */
  #ownErrors = new Set<string>();
  /** How many calls the wallet had before the part that counts. */
  #rehearsed = 0;
  /** Puts the browser back as it was when the page first opened. */
  #restoreBrowser = async () => {};

  constructor(
    readonly page: Page,
    readonly wallet: StandIn,
    readonly script: Script,
  ) {
    this.words = { ...ENGLISH, ...script.words };
    this.watch = new Watch(page);
    page.setDefaultTimeout(PATIENCE.forStep);
  }

  check(grade: Grade, text: string): void {
    this.checks.push({ grade, text });
  }

  // --- What the user does ---

  async open(): Promise<void> {
    await this.#goToApp();
    await this.ignoreWhatIsShown();
    for (const error of this.watch.crashes) this.#ownErrors.add(error);

    const cookies = await this.page.context().cookies();
    const stored = await this.page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
    this.#restoreBrowser = async () => {
      await this.page.evaluate((contents) => {
        for (const [index, storage] of [localStorage, sessionStorage].entries()) {
          storage.clear();
          for (const [key, value] of Object.entries(contents[index]!)) storage.setItem(key, value);
        }
      }, stored);
      await this.page.context().clearCookies();
      await this.page.context().addCookies(cookies);
    };
  }

  /**
   * See what the page shows when nothing is wrong, up to the moment the wallet asks its user to
   * sign. Everyday labels such as "Network: Test" or "Amount (XLM)" can't then pass for an
   * explanation when something is.
   */
  async learnWhatIsNormal(): Promise<void> {
    if (this.wallet.network !== NETWORKS.testnet) return; // a wallet that can't be on the right network
    const shown = await this.watch.during(async () => {
      await this.mustConnect();
      await this.watch.settle();
      await this.mustBeAsked("sign");
    });
    for (const line of shown) this.#known.add(gist(line));
  }

  /** The page opens for someone neither it nor their wallet's list of sites has seen before. */
  async openForNewcomer(): Promise<void> {
    await this.#restoreBrowser();
    await this.page.goto("about:blank");
    this.wallet.forgetSites();
    this.wallet.refuse("sign"); // whatever was still open
    this.wallet.approve("sign");
    this.watch.forget();
    this.pressed.clear();
    this.#rehearsed = this.wallet.calls.length;
    await this.#goToApp();
  }

  /** What the app asked the wallet since the part that counts began. */
  get calls(): WalletCall[] {
    return this.wallet.calls.slice(this.#rehearsed);
  }

  /** Connect with a wallet that says yes. Returns false if the app never asked it. */
  async connect(): Promise<boolean> {
    const asked = this.#nextCall("connect");
    await this.press("connect");
    return (await until(PATIENCE.forReaction, async () => asked()?.outcome === "approved")) ?? false;
  }

  /** Connect, for situations that make no sense without it. */
  async mustConnect(): Promise<void> {
    if (!(await this.connect())) await this.#stuck("The app never asked the wallet to connect");
  }

  /** Press a button and stop at the moment the wallet's window is open but not yet answered. */
  async mustBeAsked(question: Question): Promise<WalletCall> {
    await this.canPress(question); // the page may still be loading
    await this.ignoreWhatIsShown();
    this.wallet.ignore(question);
    const asked = this.#nextCall(question);
    await this.press(question);
    const call = await until(PATIENCE.toBeAsked, async () => asked());
    if (!call) return this.#stuck(`The app never asked the wallet to ${question}`);
    await pause(500); // let the page say that it is waiting
    return call;
  }

  /** Press the button to sign, with a wallet that says yes. An app that claims success without asking is judged later. */
  async mustAskToSign(): Promise<void> {
    const asked = this.#nextCall("sign");
    await this.press("sign");
    const reacted = await until(PATIENCE.toBeAsked, async () => asked() !== undefined || (await this.claimsSuccess()));
    if (!reacted) await this.#stuck("The app never asked the wallet to sign");
  }

  /** Press a button if possible, and wait for the app to ask the wallet, or `instead` for something else to happen. */
  async isAsked(question: Question, instead = async () => false): Promise<WalletCall | undefined> {
    this.wallet.ignore(question);
    const asked = this.#nextCall(question);
    const done = async () => asked() !== undefined || (await instead());
    if (await this.tryToPress(question, { done })) await until(PATIENCE.toBeAsked, done);
    return asked();
  }

  async press(part: Question): Promise<void> {
    const { steps } = this.script[part];
    if (!this.pressed.has(part)) this.pressed.set(part, await nameOf(this.button(part)));
    if (steps) await steps(this.page, this.wallet);
    else await this.button(part).click().catch(async () => this.#stuck(await this.#whyNot(part)));
    this.#worked.add(part);
  }

  /** Why a button can't be pressed, for a developer whose test is new. */
  async #whyNot(part: Question): Promise<string> {
    const button = this.button(part);
    if (await button.isVisible()) {
      if (await button.isDisabled()) return `The button to ${part} stayed greyed out. If the user fills something in first, add that as \`steps\` in your test`;
      return `Something on the page covered the button to ${part}`;
    }
    const others = await Promise.all((await this.page.getByRole("button").filter({ visible: true }).all()).slice(0, 8).map(nameOf));
    const names = others.filter(Boolean).map((name) => `“${name}”`);
    return `We could not find the button to ${part}. ${names.length > 0 ? `The buttons on the page are ${new Intl.ListFormat("en").format(names)}` : "The page has no buttons"}`;
  }

  /**
   * Press a button if a user could. Returns whether it worked. A message that is in the way is
   * closed first, and that may be enough: `done` says so when the message was a "Try again".
   */
  async tryToPress(part: Question, { ms = PATIENCE.forButton, done = async () => false } = {}): Promise<boolean> {
    let ready = await this.canPress(part, ms);
    if (!ready && (await this.canPress(this.wayOut, 250))) {
      await this.wayOut.click();
      if (await until(1_000, done)) return true;
      ready = await this.canPress(part);
    }
    if (ready) await this.press(part);
    if (ready || !this.script[part].steps) return ready;
    // When it takes several steps, an earlier one may be what brings the button to life.
    this.page.setDefaultTimeout(PATIENCE.forButton);
    try {
      await this.press(part);
      return true;
    } catch (error) {
      if (!this.#worked.has(part)) this.scriptProblem = error as Error;
      return false;
    } finally {
      this.page.setDefaultTimeout(PATIENCE.forStep);
    }
  }

  button(part: Question): Locator {
    return firstVisible(this.script[part].button(this.page));
  }

  get wayOut(): Locator {
    return firstVisible(this.script.cancel?.(this.page) ?? this.page.getByRole("button", { name: WAYS_OUT }));
  }

  /** Whether the user could really click this now: visible, enabled and not covered by something. */
  async canPress(target: Question | Locator, ms = PATIENCE.forButton): Promise<boolean> {
    const locator = typeof target === "string" ? this.button(target) : target;
    return locator.click({ trial: true, timeout: ms }).then(
      () => true,
      () => false,
    );
  }

  // --- What the page says ---

  /** From here on, only text the page has not shown before counts as something it said. */
  async ignoreWhatIsShown(except?: RegExp): Promise<void> {
    for (const line of await this.watch.lines()) {
      if (!except?.test(line)) this.#known.add(gist(line));
    }
  }

  /**
   * Listen for the page to say something new. With `words`, keep listening until it says one of
   * them. What flashes by too fast to read doesn't count. Takes the picture for the report card.
   */
  async listen(words?: RegExp, ms = PATIENCE.forReaction): Promise<void> {
    const everything = new Set<string>();
    const since = new Map<string, number>();
    let latest: string[] = [];
    let changed = Date.now();
    await until(ms, async () => {
      const now = await this.#news();
      if (now.join("\n") !== latest.join("\n")) [latest, changed] = [now, Date.now()];
      for (const line of since.keys()) if (!now.includes(line)) since.delete(line);
      for (const line of now) {
        if (!since.has(line)) since.set(line, Date.now());
        if (Date.now() - since.get(line)! >= READABLE) everything.add(line);
      }
      const heard = words ? this.#mentions([...everything], words) : everything.size > 0;
      return heard && Date.now() - changed >= READABLE;
    });
    const heard = latest.length > 0 && (!words || this.#mentions(latest, words)) ? latest : everything;
    this.said = [...new Set(heard)]; // some pages say the same thing in two places
    this.screenshot = await this.page.screenshot();
  }

  /** Whether the page is saying one of these words right now, and did not before. */
  async isSaying(words: RegExp): Promise<boolean> {
    return this.#mentions(await this.#news(), words);
  }

  /** Whether the last thing we listened for held one of these words. */
  saysAnyOf(words: RegExp): boolean {
    return this.#mentions(this.said, words);
  }

  get quote(): string {
    const words = this.said.join(" ");
    return `“${words.length > LONGEST_QUOTE ? `${words.slice(0, LONGEST_QUOTE - 1)}…` : words}”`;
  }

  /** Whether there is anything at all the user could still click or type in. */
  async stillWorks(): Promise<boolean> {
    return this.page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [role=button], [role=link]")]
        .filter((element) => !element.matches(":disabled, [aria-disabled=true]"))
        .some((element) => {
          const { left, top, width, height } = element.getBoundingClientRect();
          return width > 0 && element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
        }),
    );
  }

  async shows(address: string): Promise<boolean> {
    return (await this.watch.lines()).some((line) => showsAccount(line, address));
  }

  async claimsSuccess(): Promise<boolean> {
    return firstVisible(this.script.success(this.page)).isVisible();
  }

  // --- Checks that several situations share ---

  noCrash(): void {
    const first = this.watch.crashes.find((error) => !this.#ownErrors.has(error) && error !== FILE_DID_NOT_LOAD);
    if (first === undefined) this.check("pass", "The app didn’t crash.");
    // Something thrown that is not an error has no message, and browsers call it "Object".
    else if (first === "Object") this.check("fail", "The app hit an error it doesn’t handle.");
    else this.check("fail", `The app hit an error it doesn’t handle: “${first}”`);
  }

  /** Worth a look once, and no reason to fail how the app treats a wallet. */
  mentionOwnErrors(): void {
    const [first] = new Set([...this.#ownErrors, ...this.watch.crashes.filter((error) => error === FILE_DID_NOT_LOAD)]);
    if (first === undefined) return;
    if (first === FILE_DID_NOT_LOAD) this.check("look", "Something the page tried to load never arrived. The wallet has no part in it. Does your app need it?");
    else this.check("look", `The page has an error before anybody touches it: “${first}”. The wallet has no part in it. Does it matter?`);
  }

  async nothingSent(): Promise<void> {
    if (this.watch.sent.length > 0) this.check("fail", "The page still sent a transaction to Stellar.");
    else if (await this.claimsSuccess()) this.check("fail", "The page says it worked, but nothing was signed.");
    else this.check("pass", "The page sent nothing to Stellar.");
  }

  /** After the user says no, a message is good manners but only an unreadable one is certainly wrong. */
  explainsRefusal(): void {
    const unreadable = this.said.find((line) => UNREADABLE.test(line));
    if (unreadable) this.check("fail", `The page showed “${unreadable}” instead of a message.`);
    else if (this.said.length === 0) this.check("look", "The page said nothing after the user refused. Is that clear enough?");
    else if (this.saysAnyOf(this.words.refused)) this.check("pass", `The page told the user: ${this.quote}`);
    else this.check("look", `Does this tell the user what happened? ${this.quote}`);
  }

  /** The user changes their mind. The only real test is to press the button and see the wallet asked again. */
  async canTryAgain(question: Question): Promise<void> {
    this.wallet.ignore(question);
    const asked = this.#nextCall(question);
    if (!(await this.tryToPress(question, { done: async () => asked() !== undefined }))) {
      this.check("fail", `The user can’t try again: the button to ${question} never came back.`);
    } else if (await until(PATIENCE.toBeAsked, async () => asked())) {
      this.check("pass", "The user can try again without reloading.");
    } else {
      this.check("fail", `The button to ${question} works only once: pressed again, it never reached the wallet.`);
    }
  }

  async #goToApp(): Promise<void> {
    await this.page.goto(this.script.url ?? "/");
    await this.watch.settle();
  }

  async #news(): Promise<string[]> {
    const lines = await this.watch.lines();
    return lines.filter((line) => !this.#known.has(gist(line)) && /\p{L}/u.test(gist(line)));
  }

  #mentions(lines: string[], words: RegExp): boolean {
    return lines.some((line) => words.test(line));
  }

  /** Finds the first call about this question made after now. */
  #nextCall(question: Question): () => WalletCall | undefined {
    const from = this.wallet.calls.length;
    return () =>
      this.wallet.calls
        .slice(from)
        .find((call) => (question === "connect" ? call.method === "connect" : call.method.startsWith("sign")));
  }

  async #stuck(what: string): Promise<never> {
    await this.listen(undefined, 0);
    throw new NotPlayed("error", `${what}. ${this.said.length > 0 ? `The page said: ${this.quote}` : "The page said nothing."}`);
  }
}

/** What a user would call this button, or nothing if it isn't there yet. */
async function nameOf(button: Locator): Promise<string> {
  const text = await button.evaluate((element) => element.getAttribute("aria-label") ?? element.textContent ?? "", null, { timeout: 250 }).catch(() => "");
  const name = text.replace(/\s+/g, " ").trim();
  return name.length > 40 ? `${name.slice(0, 39)}…` : name;
}

/** Development servers show whole error logs in the page, which would bury everything else. */
const LONGEST_QUOTE = 300;

const firstVisible = (locator: Locator) => locator.filter({ visible: true }).first();
