// The dashboard as a developer uses it, with a small project of its own and its real server.
import { mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { request as ask } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test as base, type Page } from "@playwright/test";
import { addFolder, idOf } from "../src/app/projects.js";
import { saveRun } from "../src/app/runs.js";
import { Dashboard } from "../src/app/server.js";
import type { Status } from "../src/rehearsal/result.js";

const SHOP = fileURLToPath(new URL("shop", import.meta.url));
const MODULES = fileURLToPath(new URL("../../../node_modules", import.meta.url));

const newFolder = async () => realpath(await mkdtemp(join(tmpdir(), "understudy-")));

/** A project folder with nothing of ours in it. With `installed`, it has everything it needs. */
async function newProject(name: string, installed = true): Promise<string> {
  const folder = await newFolder();
  await writeFile(join(folder, "package.json"), JSON.stringify({ name, type: "module" }));
  if (installed) await symlink(MODULES, join(folder, "node_modules"));
  return folder;
}

const entry = (number: number, status: Status, changes = {}) => ({
  app: "Shop", wallet: "Freighter", number, title: `Situation ${number}`, about: "What should happen.", helps: "What helps.", status, checks: [{ grade: "pass" as const, text: "Checked." }], said: [], ...changes,
});

const test = base.extend<{ dashboard: Dashboard; open: (page: Page, hash?: string) => Promise<void> }>({
  dashboard: async ({}, use) => {
    process.env.UNDERSTUDY_HOME = await newFolder();
    const dashboard = new Dashboard();
    await dashboard.open(0);
    await use(dashboard);
    await dashboard.close();
  },
  open: async ({ dashboard }, use) => {
    const problems: string[] = [];
    await use(async (page, hash = "") => {
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
      await page.goto(`${dashboard.address}/${hash}`);
    });
    expect(problems, "errors in the page").toEqual([]);
  },
});

test.describe("the server", () => {
  /** A request as another program could send it, with any headers it likes. */
  const send = (address: string, method: string, path: string, headers = {}, body = "{}") =>
    new Promise<{ status: number; headers: Record<string, unknown>; text: string }>((done, fail) => {
      const { port } = new URL(address);
      const request = ask({ host: "127.0.0.1", port, method, path, headers }, async (response) => {
        let text = "";
        for await (const chunk of response) text += chunk;
        done({ status: response.statusCode!, headers: response.headers, text });
      });
      request.on("error", fail).end(method === "POST" ? body : undefined);
    });

  test("gives nothing to a site that points its own name here", async ({ dashboard }) => {
    for (const path of ["/", "/api/news", "/api/hello"]) {
      expect((await send(dashboard.address, "GET", path, { host: "evil.example" })).status, path).toBe(403);
    }
  });

  test("takes orders only from its own page", async ({ dashboard }) => {
    const paths = ["/api/run", "/api/play", "/api/order", "/api/stop", "/api/start"];
    for (const path of paths) {
      for (const headers of [{}, { origin: "http://evil.example" }, { origin: "null" }]) expect((await send(dashboard.address, "POST", path, headers)).status, path).toBe(403);
    }
    expect((await send(dashboard.address, "POST", "/api/stop", { origin: dashboard.address })).status).toBe(200);
    expect((await send(dashboard.address, "POST", "/hand/guess", {}, "{}")).status).toBe(403);
    expect((await send(dashboard.address, "DELETE", "/api/run", { origin: dashboard.address })).status).toBe(405);
  });

  test("shares pictures of known runs and no other file", async ({ dashboard }) => {
    const project = await newProject("shop", false);
    await addFolder(project);
    const { id } = await saveRun(project, [{ ...entry(1, "pass"), screenshot: Buffer.from("a picture").toString("base64") }]);
    const get = (path: string) => send(dashboard.address, "GET", `/pictures/${path}`);
    expect(await get(`${idOf(project)}/${id}/1.png`)).toMatchObject({ status: 200, text: "a picture" });
    for (const path of [`${idOf(project)}/${id}/run.json`, `${idOf(project)}/../../package.json`, `${idOf(project)}/${id}/..%2frun.json`, `unknown/${id}/1.png`]) expect((await get(path)).status, path).toBe(404);
  });

  test("lets the page load nothing from elsewhere", async ({ dashboard }) => {
    const { headers } = await send(dashboard.address, "GET", "/");
    expect(headers["content-security-policy"]).toContain("default-src 'none'; script-src 'self'; style-src 'self'");
  });

  test("never writes over a file that is there", async ({ dashboard }) => {
    const project = await newProject("shop", false);
    await addFolder(project);
    await writeFile(join(project, "shop.understudy.ts"), "mine");
    const answers = { app: "Shop", wallets: ["freighter"], connect: "a", picks: false, sign: "b", success: "c", address: "http://localhost:1", start: "" };
    const { status, text } = await send(dashboard.address, "POST", "/api/start", { origin: dashboard.address }, JSON.stringify({ project: idOf(project), answers }));
    expect([status, JSON.parse(text).problem]).toEqual([400, "There already is a file called shop.understudy.ts, so nothing was changed in it."]);
    expect(await readFile(join(project, "shop.understudy.ts"), "utf8")).toBe("mine");
  });
});

test("runs one situation for real, and remembers it", async ({ page, open }) => {
  await rm(join(SHOP, ".understudy"), { recursive: true, force: true });
  await addFolder(SHOP);
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ready for the first run");
  await expect(page.getByRole("button", { name: /Shop/ })).toContainText("Not played yet");

  await page.goto(`${page.url().split("#")[0]}#results?app=Shop&wallet=Freighter&situation=2`);
  await expect(page.getByText("This hasn’t been played yet.")).toBeVisible();
  await page.getByRole("button", { name: "Run it" }).click();
  await expect(page.getByRole("status")).toContainText(/Starting|played/);
  await expect(page.locator(".shot footer")).toContainText("Playing");
  await expect(page.locator(".shot footer")).toContainText("Passed", { timeout: 40_000 });
  await expect(page.locator(".talk li").last()).toHaveText("Your page saidYou declined, so nothing is connected.");
  await expect(page.getByRole("img", { name: "Shop at the end of" })).toBeVisible();
  // Most pages keep their content in the middle, so the picture opens there.
  const seen = await page.locator(".scroll").evaluate((view) => (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth);
  expect(seen).toBeCloseTo(0.5, 1);

  await page.getByRole("link", { name: "Runs" }).click();
  await expect(page.locator(".run")).toHaveText(/^Today at \d\d:\d\dShop, Freighter: The user refuses to connectFirst runWorking$/);
  await rm(join(SHOP, ".understudy"), { recursive: true });
});

test("a run can be stopped", async ({ page, open }) => {
  await addFolder(SHOP);
  await open(page);
  await page.getByRole("button", { name: "Run it" }).click();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("button", { name: "Run it" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a new project is set up on the page", async ({ page, open }) => {
  const project = await newProject("corner-shop");
  await addFolder(project);
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which buttons do we press?");
  const save = page.getByRole("button", { name: "Save and run" });
  await expect(save).toBeDisabled();
  await page.getByLabel("What does the button to sign say?").fill("Pay “now”");
  await page.getByLabel("What does the page show once it worked?").pressSequentially("Paid");
  await expect(page.getByLabel("What does the page show once it worked?")).toBeFocused();
  await page.getByLabel("LOBSTR").check();
  await expect(page.locator(".code")).toContainText('["freighter", "lobstr"]');
  await expect(page.locator(".code")).toContainText('name: "Pay “now”"');
  await page.getByLabel("Where does your app run?").fill("http://localhost:9");
  await page.getByLabel("Which command starts it?").fill("node --eval 0"); // an app that stops at once
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "corner-shop could not be played" })).toBeVisible({ timeout: 20_000 });
  expect(await readFile(join(project, "corner-shop.understudy.ts"), "utf8")).toContain("rehearse(");
});

test("says what to install, and moves on once it is there", async ({ page, open }) => {
  const project = await newProject("bare", false);
  await addFolder(project);
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Two things to install");
  await expect(page.getByText("npm install --save-dev stellar-understudy @playwright/test")).toBeVisible();
  await symlink(MODULES, join(project, "node_modules"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which buttons do we press?");
});

test("the page for adding an app moves on when the command has run there", async ({ page, open }) => {
  await addFolder(SHOP);
  await open(page, "#add");
  await expect(page.getByText("npx stellar-understudy")).toBeVisible();
  await addFolder(await newProject("second"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which buttons do we press?");
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.locator(".row")).toHaveCount(2);
});

test("shows what each run changed, and old runs as they were", async ({ page, open }) => {
  const project = await newProject("shop", false);
  await addFolder(project);
  await saveRun(project, [entry(1, "pass"), entry(2, "fail")], new Date(Date.now() - 120_000));
  await saveRun(project, [entry(1, "fail"), entry(2, "pass")], new Date(Date.now() - 60_000));
  await open(page, "#runs");
  await expect(page.locator(".run")).toContainText(["1 new problem, 1 problem fixed", "First run"]);
  await page.locator(".run").last().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Situation 2");
  await page.getByRole("link", { name: "Show the latest" }).click();
  await expect(page.locator(".side h2").first()).toHaveText("To fix");
  await expect(page.locator(".item").first()).toContainText("Situation 1");
});

test("every page fits every screen, with room for a thumb", async ({ page, open }) => {
  const project = await newProject("shop", false);
  await addFolder(project);
  const long = "Averyveryverylongnamewithoutanyspaces ".repeat(3);
  const wallets = ["Freighter", "MetaMask", "LOBSTR"];
  await saveRun(project, wallets.flatMap((wallet) => [entry(1, "pass", { wallet }), entry(2, "error", { wallet, reason: long }), entry(3, "look", { wallet }), entry(4, "skipped", { wallet, reason: "No." })]));
  await saveRun(project, [entry(1, "fail", { app: long, title: long, story: [{ who: "page", text: "Your page said", quote: "x".repeat(400) }] })]);
  await open(page);
  for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    for (const hash of ["#overview", "#results", "#results?app=Shop&situation=2", "#runs", "#situations", "#add", "#play", "#setup"]) {
      await page.goto(`${page.url().split("#")[0]}${hash}`);
      const faults = await page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        const small = [...document.querySelectorAll("main a, main button, main select, main input, header a")].filter((element) => {
          const { width, height } = element.getBoundingClientRect();
          return width > 0 && Math.min(width, height) < 43.5 && !element.closest("p, label");
        });
        const wide = [...document.querySelectorAll("main *")].filter((element) => element.getBoundingClientRect().right > clientWidth);
        return [...(scrollWidth > clientWidth ? [`scrolls sideways: ${wide.at(-1)?.outerHTML.slice(0, 120)}`] : []), ...small.map((element) => `too small: ${element.outerHTML.slice(0, 120)}`)];
      });
      expect(faults, `${hash} at ${width}`).toEqual([]);
    }
  }
});

test("works with a keyboard alone, and keeps its place", async ({ page, open }) => {
  const project = await newProject("shop", false);
  await addFolder(project);
  await saveRun(project, [entry(1, "fail"), entry(2, "fail")]);
  await open(page, "#results");
  await page.getByRole("link", { name: "Situation 2" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Situation 2");
  await expect(page.getByRole("link", { name: "Situation 2" })).toBeFocused();
  await saveRun(project, [entry(2, "pass")], new Date(Date.now() + 1_000)); // news arrives and the page is drawn again
  await expect(page.locator(".shot footer")).toContainText("Passed");
  await expect(page.getByRole("link", { name: "Situation 2" })).toBeFocused();
});
