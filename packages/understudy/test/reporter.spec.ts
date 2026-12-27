// The report card itself: does it say what happened, and can a page's own text harm it?
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import type { FullConfig, Suite, TestCase, TestResult } from "@playwright/test/reporter";
import { ANNOTATION, RESULT_ATTACHMENT, SCREENSHOT_ATTACHMENT, type Billing, type Result } from "../src/rehearsal/result.js";
import ReportCard from "../src/report/reporter.js";

const billing: Billing = { app: "Shop", wallet: "Freighter", number: 1, title: "It works", about: "It should work.", helps: "Try this." };
/** The smallest picture there is. */
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

interface Attempt {
  result?: Result;
  screenshot?: Buffer;
  status?: TestResult["status"];
  /** What Playwright says when it stopped the test itself. */
  error?: string;
}

/** One test as Playwright describes it, after each of these attempts. */
const performed = (about: Partial<Billing>, ...attempts: Attempt[]) =>
  ({
    annotations: [{ type: ANNOTATION, description: JSON.stringify({ ...billing, ...about }) }],
    results: attempts.map(({ result, screenshot, status = "passed", error }) => ({
      status,
      ...(error && { error: { message: error } }),
      attachments: [
        ...(result ? [{ name: RESULT_ATTACHMENT, contentType: "application/json", body: Buffer.from(JSON.stringify(result)) }] : []),
        ...(screenshot ? [{ name: SCREENSHOT_ATTACHMENT, contentType: "image/png", body: screenshot }] : []),
      ],
    })),
  }) as unknown as TestCase;

async function report(...tests: TestCase[]) {
  const project = await mkdtemp(join(tmpdir(), "understudy-"));
  const reporter = new ReportCard();
  const config = { configFile: join(project, "playwright.config.ts"), reporter: [["list"], ["stellar-understudy/reporter"]] } as unknown as FullConfig;
  reporter.onBegin(config, { allTests: () => tests } as unknown as Suite);
  await reporter.onEnd();
  const read = (name: string) => readFile(join(project, "understudy-report", name), "utf8");
  return {
    address: pathToFileURL(join(project, "understudy-report", "index.html")).href,
    data: JSON.parse(await read("report.json").catch(() => "[]")),
    runs: await readdir(join(project, ".understudy", "runs")).catch(() => []),
  };
}

const passed: Result = { status: "pass", checks: [{ grade: "pass", text: "Fine." }], said: [] };
const failed: Result = { status: "fail", checks: [{ grade: "fail", text: "Not fine." }], said: [] };

test("one file shows every app, and what each wallet did", async ({ page }) => {
  const story: Result["story"] = [{ who: "user", text: "The user pressed “Pay”" }, { who: "wallet", text: "Freighter told your page", quote: "No." }, { who: "page", text: "Your page said", quote: "" }];
  const { address, data, runs } = await report(
    performed({ title: "First" }, { result: passed }),
    performed({ number: 2, title: "Second" }, { result: { ...failed, story }, screenshot: PIXEL }),
    performed({ app: "Bank", wallet: "LOBSTR", title: "First", note: "Mind this." }, { result: passed }),
  );
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 problem to fix");
  await expect(page.getByText("1 of the 3 situations we played went wrong.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Shop/ })).toContainText("1 to fix");
  await expect(page.getByRole("button", { name: /Bank/ })).toContainText("Working");

  await page.getByRole("link", { name: "Failed: Second, Freighter" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Second");
  await expect(page.locator(".talk li")).toHaveText(["The user pressed “Pay”", "Freighter told your pageNo.", "Your page saidNothing"]);
  await expect(page.getByText("Not fine.")).toBeVisible();
  await expect(page.getByText("Try this.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Shop at the end of “Second”" })).toHaveJSProperty("naturalWidth", 1);

  await page.getByLabel("App", { exact: true }).selectOption("Bank");
  await expect(page.getByText("Mind this.")).toBeVisible();
  expect(data.map((entry: Billing & Result) => [entry.number, entry.status])).toEqual([[1, "pass"], [2, "fail"], [1, "pass"]]);
  expect(runs).toHaveLength(1);
});

test("a report card offers nothing that needs the dashboard", async ({ page }) => {
  const { address } = await report(performed({}, { result: failed, screenshot: PIXEL }));
  await page.goto(address);
  await expect(page.getByRole("navigation", { name: "Pages" }).getByRole("link")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /Run/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Results" }).click();
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Run/ })).toHaveCount(0);
});

test("situations that can't be played don't count, and say why", async ({ page }) => {
  const skipped: Result = { status: "skipped", checks: [], said: [], reason: "Not with this wallet." };
  const { address } = await report(performed({ number: 1 }, { result: skipped }), performed({ number: 2 }, { result: passed }));
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Everything works");
  await expect(page.getByText("Your app coped with the one situation we played.")).toBeVisible();
  await page.getByRole("link", { name: "Can’t be played" }).click();
  await expect(page.getByText("Not with this wallet.")).toBeVisible();
});

test("shows text from the page under test as text, never as HTML", async ({ page }) => {
  const nasty = `</script><img src=x onerror="window.hacked = true"><script>window.hacked = true</script>`;
  const result: Result = { status: "fail", checks: [{ grade: "fail", text: nasty }], said: [nasty], story: [{ who: "page", text: nasty, quote: nasty }], page: `http://localhost/${nasty}` };
  const { address } = await report(
    performed({ app: nasty, title: nasty, about: nasty, helps: nasty, note: nasty, wallet: nasty }, { result }),
    performed({ app: nasty, title: nasty, number: 2 }, { result: { ...result, status: "error", reason: nasty } }),
  );
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto(address);
  await expect(page.getByRole("button", { name: nasty })).toBeVisible();
  for (const number of [1, 2]) {
    await page.goto(`${address}#results?situation=${number}`);
    await expect(page.locator(".story h1")).toHaveText(nasty);
    await expect(page.locator("main img, main script")).toHaveCount(0);
  }
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
  expect(errors).toEqual([]);
});

test("a later attempt replaces an earlier one", async () => {
  const { data } = await report(performed({}, { result: failed }, { result: passed }));
  expect(data).toHaveLength(1);
  expect(data[0].status).toBe("pass");
});

test("a test that was cut short is listed as not run, not left out", async () => {
  const { data } = await report(performed({}, { status: "timedOut" }));
  expect(data[0]).toMatchObject({ status: "error", reason: expect.stringContaining("stopped before it could finish") });
});

test("what someone stopped halfway leaves no trace", async () => {
  const skipped: Result = { status: "skipped", checks: [], said: [], reason: "Not with this wallet." };
  const { runs } = await report(performed({}, { status: "interrupted" }), performed({ number: 2 }, { result: skipped }));
  expect(runs).toEqual([]);
});

test("a browser that can't start is explained once, in one line", async () => {
  const printed: string[] = [];
  const { log } = console;
  console.log = (text: string) => printed.push(text);
  try {
    for (const [error, advice] of [
      ["browserType.launch: Executable doesn't exist at /somewhere", "npx playwright install chromium"],
      ["browserType.launch: closed\nBrowser logs:\n<launching> chrome\nerror while loading shared libraries: libglib-2.0.so.0", "npx playwright install --with-deps chromium"],
    ] as const) {
      const attempt: Attempt = { status: "failed", error };
      const { data } = await report(performed({}, attempt), performed({ number: 2 }, attempt));
      expect(data[0].reason).toContain(`Run: ${advice}`);
      expect(printed.join("\n").split(advice)).toHaveLength(2);
      printed.length = 0;
    }
  } finally {
    console.log = log;
  }
});
