// Plays a project's situations by starting the project's own Playwright, and listens to how it goes.
import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { HAND, type InHand, type Order } from "../rehearsal/by-hand.js";
import { TAG, type Billing } from "../rehearsal/result.js";
import { hear, LIVE, type News } from "../report/live.js";
import { configOf, idOf, resolveFrom } from "./projects.js";
import type { Busy, Wanted } from "./state.js";

/** What one project's Playwright last told us. */
export interface Learned {
  situations?: Billing[];
  trouble?: string;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Playwright picks tests by a pattern that it holds against their full titles and tags. */
export function patternFor({ app, wallet, number }: Wanted): string {
  if (app === undefined) return TAG;
  return `${escaped(app)} with ${wallet === undefined ? ".+" : escaped(wallet)} ${number === undefined ? "\\d" : number}\\. `;
}

const NOTHING_TO_PLAY = /No tests found/;
/** How long Playwright gets to close the browsers and the app after being asked to stop. */
const TIME_TO_LEAVE = 5_000;

export class Runner {
  busy: Busy | undefined;
  readonly learned = new Map<string, Learned>();
  #child: ChildProcess | undefined;
  #stopped = false;
  #orders: Order[] = [];

  constructor(readonly onChange: () => void) {}

  /** Find out which situations a project has, without playing them. */
  async list(folder: string): Promise<void> {
    await this.#playwright(folder, ["--list", "--grep", TAG], {}, () => undefined);
    this.onChange();
  }

  /** Play situations, one project after the other. */
  async run(folders: string[], wanted: Wanted): Promise<void> {
    await this.#whileBusy("run", wanted, async (busy) => {
      for (const folder of folders) {
        if (this.#stopped) return;
        const project = idOf(folder);
        await this.#playwright(folder, ["--grep", patternFor(wanted)], {}, (news) => {
          if (news.is === "begin") busy.total += news.situations.length;
          if (news.is === "playing") busy.playing.push({ ...news.situation, project });
          if (news.is === "played") {
            busy.playing = busy.playing.filter((each) => each.app !== news.situation.app || each.wallet !== news.situation.wallet || each.number !== news.situation.number);
            busy.played.push({ ...news.situation, project, status: news.status });
          }
        });
      }
    });
  }

  /** Open an app in a window of its own, with the wallet in the hands of a person at `door`. */
  async play(folder: string, wanted: Wanted, door: string): Promise<void> {
    this.#orders = [];
    await this.#whileBusy("play", wanted, () =>
      this.#playwright(folder, ["--headed", "--workers=1", "--retries=0", "--grep", patternFor(wanted)], { [HAND]: door }, () => undefined),
    );
  }

  order(order: Order): void {
    if (this.busy?.hand) this.#orders.push(order);
  }

  /** News from the wallet in the open window. Returns what to do next. */
  handOver(news: InHand): Order[] {
    if (this.busy?.doing !== "play") return [];
    const changed = JSON.stringify(news) !== JSON.stringify(this.busy.hand);
    this.busy.hand = news;
    if (changed) this.onChange();
    return this.#orders.splice(0);
  }

  stop(): void {
    this.#stopped = true;
    const child = this.#child;
    if (!child) return;
    child.kill("SIGINT"); // Playwright then closes the browsers and the app it started
    setTimeout(() => child.exitCode === null && child.kill("SIGKILL"), TIME_TO_LEAVE).unref();
  }

  async #whileBusy(doing: Busy["doing"], wanted: Wanted, work: (busy: Busy) => Promise<void>): Promise<void> {
    if (this.busy) throw new Error("Something is already playing.");
    this.#stopped = false;
    this.busy = { doing, wanted, total: 0, playing: [], played: [] };
    this.onChange();
    try {
      await work(this.busy);
    } finally {
      this.busy = undefined;
      this.onChange();
    }
  }

  async #playwright(folder: string, options: string[], env: Record<string, string>, onNews: (news: News) => void): Promise<void> {
    const id = idOf(folder);
    const listing = options.includes("--list");
    // A run and a listing can overlap, so both write in the same place, and only a run starts afresh.
    const learned: Learned = this.learned.get(id) ?? {};
    this.learned.set(id, learned);
    if (!listing) delete learned.trouble;

    const cli = resolveFrom(folder, "@playwright/test/cli");
    const reporter = resolveFrom(folder, "stellar-understudy/reporter");
    const config = configOf(folder);
    if (!cli || !reporter || !config) return; // the dashboard shows what is missing

    const child = spawn(process.execPath, [cli, "test", "--config", config, "--reporter", reporter, ...options], {
      cwd: folder,
      env: { ...process.env, FORCE_COLOR: "0", [LIVE]: folder, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (!listing) this.#child = child;

    let trouble = "";
    const output: string[] = [];
    const wholeProject = options.includes(TAG);
    const read = (line: string) => {
      const news = hear(line);
      if (!news) return void output.push(line);
      if (news.is === "trouble") trouble ||= news.message;
      if (news.is === "begin" && wholeProject) {
        if (!learned.situations) delete learned.trouble; // that was about not being able to list them
        learned.situations = news.situations;
      }
      onNews(news);
      if (!listing) this.onChange();
    };
    const reading = [child.stdout, child.stderr].map((stream) => new Promise((done) => createInterface(stream).on("line", read).on("close", done)));
    const code = await new Promise<number | null>((done) => child.on("close", done).on("error", (error) => ((trouble = error.message), done(1))));
    await Promise.all(reading);
    if (this.#child === child) this.#child = undefined;

    // Failed situations also end in an error code, but those are results and not trouble.
    if (!trouble && code !== 0 && learned.situations === undefined) trouble = output.join("\n").trim().slice(-2_000);
    if (NOTHING_TO_PLAY.test(trouble)) {
      if (wholeProject) learned.situations = [];
      else learned.trouble = "That situation is no longer in this project’s tests. Run everything again to see what is.";
    } else if (trouble && !this.#stopped) {
      learned.trouble = trouble;
    }
  }
}
