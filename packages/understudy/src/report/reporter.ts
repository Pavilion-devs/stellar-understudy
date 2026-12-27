import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import type { FullConfig, Reporter, Suite, TestCase, TestError, TestResult } from "@playwright/test/reporter";
import {
  ANNOTATION,
  RESULT_ATTACHMENT,
  SCREENSHOT_ATTACHMENT,
  readable,
  type Billing,
  type Result,
  type Status,
} from "../rehearsal/result.js";
import { HAND } from "../rehearsal/by-hand.js";
import { reportCard } from "../app/page.js";
import { saveRun } from "../app/runs.js";
import type { State } from "../app/state.js";
import { performances, type Entry } from "./entries.js";
import { LIVE, tell } from "./live.js";

export interface ReportOptions {
  /** Where to write the report card. Default: `understudy-report`. */
  outputFolder?: string;
}

const MARKS: Record<Status, string> = { pass: "✓", look: "?", fail: "✗", error: "!", skipped: "-" };

/**
 * Saves every run for the dashboard, and writes a report card that can be shared as one file.
 * Add it to `playwright.config.ts`:
 *
 * ```ts
 * reporter: [["list"], ["stellar-understudy/reporter"]]
 * ```
 */
export default class ReportCard implements Reporter {
  readonly #folder: string;
  #root = process.cwd();
  #alone = false;
  #suite: Suite | undefined;
  /** Set when the dashboard started this run and is listening. */
  readonly #live = process.env[LIVE];

  constructor(options: ReportOptions = {}) {
    this.#folder = options.outputFolder ?? "understudy-report";
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.#suite = suite;
    if (config.configFile) this.#root = resolve(config.configFile, "..");
    this.#alone = config.reporter.length === 1;
    if (this.#live) tell({ is: "begin", situations: suite.allTests().filter(isOurs).map(billingOf) });
  }

  onTestBegin(test: TestCase): void {
    if (this.#live && isOurs(test)) tell({ is: "playing", situation: billingOf(test) });
  }

  onError(error: TestError): void {
    const message = readable(error.message ?? error.value ?? "Playwright stopped.");
    if (this.#live) tell({ is: "trouble", message });
    else if (this.#alone) console.error(message); // nobody else would say it
  }

  async onTestEnd(test: TestCase, { status }: TestResult): Promise<void> {
    if (this.#live && isOurs(test)) tell({ is: "played", situation: billingOf(test), status: (await toEntry(test)).status });
    else if (this.#alone && isOurs(test) && status !== "skipped") console.log(`Played ${test.parent.title}: ${test.title}`);
  }

  async onEnd(): Promise<void> {
    const played = this.#suite?.allTests().filter((test) => isOurs(test) && wasPlayed(test)) ?? [];
    if (played.length === 0 || process.env[HAND]) return;
    const entries = await Promise.all(played.map(toEntry));
    // A run that was stopped early may hold nothing but situations that can't be played.
    if (entries.some(({ status }) => status !== "skipped")) await saveRun(this.#live ?? this.#root, entries);
    if (this.#live) return;

    const folder = resolve(this.#root, this.#folder);
    const page = join(folder, "index.html");
    await mkdir(folder, { recursive: true });
    await writeFile(page, reportCard(stateOf(entries)));
    const data = entries.map(({ screenshot: _, ...entry }) => entry);
    await writeFile(join(folder, "report.json"), `${JSON.stringify(data, null, 2)}\n`);

    console.log(summary(entries));
    console.log(`Report card: ${relative(process.cwd(), page)}\n`);
  }

  printsToStdio(): boolean {
    return true;
  }
}

/** Situations that someone stopped halfway say nothing about the app. */
const wasPlayed = ({ results }: TestCase) => results.length > 0 && results.at(-1)!.status !== "interrupted";

const isOurs = (test: TestCase) => test.annotations.some(({ type }) => type === ANNOTATION);

const billingOf = (test: TestCase) => JSON.parse(test.annotations.find(({ type }) => type === ANNOTATION)!.description!) as Billing;

async function toEntry(test: TestCase): Promise<Entry> {
  const result = test.results.at(-1)!; // after a retry, only the last attempt counts
  const attached = async (name: string) => {
    const attachment = result.attachments.find((each) => each.name === name);
    return attachment?.body ?? (attachment?.path ? readFile(attachment.path) : undefined);
  };
  const played = await attached(RESULT_ATTACHMENT);
  const screenshot = await attached(SCREENSHOT_ATTACHMENT);
  const outcome: Result = played
    ? JSON.parse(played.toString())
    : { status: "error", checks: [], said: [], reason: whyStopped(result) };
  return { ...billingOf(test), ...outcome, ...(screenshot && { screenshot: screenshot.toString("base64") }) };
}

/** One run, with its pictures inside. The folder stays out, because report cards get shared. */
function stateOf(entries: Entry[]): State {
  const played = entries.map(({ screenshot, ...entry }) => ({ ...entry, ...(screenshot && { picture: `data:image/png;base64,${screenshot}` }) }));
  const needs = { understudy: true, playwright: true, config: true, start: "", address: "" };
  const date = new Date().toISOString();
  return { readOnly: true, projects: [{ id: "report", name: "", folder: "", needs, runs: [{ id: date, date, played }] }] };
}

function whyStopped({ error }: TestResult): string {
  const message = error?.message && readable(error.message);
  if (!message) return "The test was stopped before it could finish.";
  if (message.includes("Executable doesn't exist")) return "Playwright’s browser isn’t installed yet. Run: npx playwright install chromium";
  if (/shared libraries|missing dependencies/.test(message)) return "Playwright’s browser needs a few things this computer doesn’t have. Run: npx playwright install --with-deps chromium";
  return `The test was stopped before it could finish. ${message}`;
}

function summary(entries: Entry[]): string {
  const lines = [""];
  for (const { heading, played, skipped } of performances(entries)) {
    lines.push(heading);
    const [first] = played;
    if (first?.status === "error" && played.length > 1 && played.every(({ reason }) => reason === first.reason)) {
      lines.push(`  ${MARKS.error} None of them could be played. ${first.reason}`, "");
      continue;
    }
    for (const { status, number, title, checks, reason } of played) {
      lines.push(`  ${MARKS[status]} ${number}. ${title}`);
      const notes = checks.filter((check) => check.grade !== "pass").map((check) => check.text);
      for (const note of reason ? [reason] : notes) lines.push(`      ${note}`);
    }
    for (const { numbers, reason } of skipped) lines.push(`  Not played: ${numbers}. ${reason}`);
    lines.push("");
  }
  return lines.join("\n");
}
