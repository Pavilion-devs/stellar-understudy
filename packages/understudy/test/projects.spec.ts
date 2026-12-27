// Everything the dashboard keeps on disk, and what it writes into somebody's project.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { addFolder, describe, idOf, knownFolders } from "../src/app/projects.js";
import { patternFor, Runner } from "../src/app/runner.js";
import { pictureFile, readRuns, runIds, runsFolder, saveRun } from "../src/app/runs.js";
import { starterFiles, type Answers } from "../src/app/starter.js";
import type { Entry } from "../src/report/entries.js";

const start = promisify(execFile);
const newFolder = async () => realpath(await mkdtemp(join(tmpdir(), "understudy-")));
const entry: Entry = { app: "Shop", wallet: "Freighter", number: 1, title: "It works", about: "", helps: "", status: "pass", checks: [], said: [] };

test("a run comes back as it was saved, with its picture beside it", async () => {
  const project = await newFolder();
  const { id } = await saveRun(project, [entry, { ...entry, number: 2, screenshot: Buffer.from("a picture").toString("base64") }]);
  const [run] = await readRuns(project);
  expect(run).toMatchObject({ id, played: [{ number: 1 }, { number: 2, picture: "2.png" }] });
  expect(await readFile(pictureFile(project, id, "2.png")!, "utf8")).toBe("a picture");
  expect(await readFile(join(project, ".understudy", ".gitignore"), "utf8")).toBe("*\n");
});

test("old runs make room, and a damaged one is passed over", async () => {
  const project = await newFolder();
  for (let day = 1; day <= 27; day++) await saveRun(project, [entry], new Date(Date.UTC(2026, 0, day)));
  const ids = await runIds(project);
  expect(ids).toHaveLength(25);
  expect([ids[0], ids.at(-1)]).toEqual(["2026-01-27T00-00-00-000Z", "2026-01-03T00-00-00-000Z"]);
  await writeFile(join(runsFolder(project), ids[0]!, "run.json"), "{ half a");
  expect(await readRuns(project)).toHaveLength(24);
});

test("only names of our own lead to a picture", () => {
  const run = "2026-01-27T00-00-00-000Z";
  expect(pictureFile("/project", run, "1.png")).toBe(`/project/.understudy/runs/${run}/1.png`);
  for (const [folder, name] of [["..", "1.png"], [run, "../../../package.json"], [run, "run.json"], [run, "%2e%2e.png"], [`${run}/..`, "1.png"]]) {
    expect(pictureFile("/project", folder!, name!)).toBeUndefined();
  }
});

test("projects are remembered once, until their folder is gone", async () => {
  process.env.UNDERSTUDY_HOME = await newFolder();
  const [here, there] = [await newFolder(), await newFolder()];
  for (const folder of [here, there]) await writeFile(join(folder, "package.json"), "{}");
  expect([await addFolder(here), await addFolder(there), await addFolder(here)]).toEqual([true, true, false]);
  await rm(there, { recursive: true });
  expect(await knownFolders()).toEqual([here]);
  await writeFile(join(process.env.UNDERSTUDY_HOME, "projects.json"), "[ half a");
  expect(await knownFolders()).toEqual([]);
});

test("guesses how an app starts, and sees what is missing", async () => {
  const folder = await newFolder();
  await writeFile(join(folder, "package.json"), JSON.stringify({ name: "shop", scripts: { dev: "next dev" }, dependencies: { next: "*" } }));
  expect(await describe(folder)).toEqual({ name: "shop", needs: { understudy: false, playwright: false, config: false, start: "npm run dev", address: "http://localhost:3000" } });
  await writeFile(join(folder, "package.json"), "{ being edi");
  expect((await describe(folder)).needs.start).toBe("");
});

test("the test we write finds Freighter in a list of wallets under either of its names", () => {
  const answers = { app: "Shop", connect: "Connect", sign: "Pay", success: "Paid", address: "http://localhost:3000", start: "" };
  const [test] = starterFiles({ ...answers, wallets: ["freighter", "lobstr"], picks: true });
  expect(test!.text).toContain('  freighter: /Freighter|Varial/i,\n  lobstr: "LOBSTR",');
});

test("one situation is picked without picking others", () => {
  const picks = (title: string, ...wanted: Parameters<typeof patternFor>) => new RegExp(patternFor(...wanted)).test(`shop.understudy.ts ${title} @understudy`);
  const wanted = { app: "Shop (new)", wallet: "Freighter", number: 2 };
  expect(picks("Shop (new) with Freighter 2. The user refuses", wanted)).toBe(true);
  expect(picks("Shop (new) with Freighter 3. The user refuses", wanted)).toBe(false);
  expect(picks("Shop (new) with LOBSTR 2. The user refuses", wanted)).toBe(false);
  expect(picks("Shop with Freighter 2. The user refuses", wanted)).toBe(false);
  expect(picks("Shop (new) with LOBSTR 7. The user switches", { app: "Shop (new)" })).toBe(true);
  expect(picks("Shop (new) with LOBSTR 7. The user switches", {})).toBe(true);
});

const answers: Answers = { app: "Shop", wallets: ["freighter", "lobstr"], connect: "Connect", picks: false, sign: "Pay", success: "Paid", address: "http://localhost:3000", start: "npm run dev" };
const awkward = 'a "quoted" `${1 + 1}` \\ </b>\n// *';

for (const [name, changes] of Object.entries({
  "a plain app": {},
  "an app with a list of wallets": { picks: true },
  "an app that is started by hand": { start: "" },
  "awkward answers": { app: awkward, connect: awkward, sign: awkward, success: awkward, start: awkward, picks: true },
} satisfies Record<string, Partial<Answers>>)) {
  test(`the first test we write is sound for ${name}`, async () => {
    const folder = await newFolder();
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    await symlink(join(root, "node_modules"), join(folder, "node_modules"));
    await writeFile(join(folder, "package.json"), '{ "type": "module" }');
    const files = starterFiles({ ...answers, ...changes });
    for (const { name, text } of files) await writeFile(join(folder, name), text);
    const options = ["--noEmit", "--strict", "--skipLibCheck", "--module", "nodenext", "--target", "es2024", "--types", "node", "--typeRoots", join(root, "node_modules/@types")];
    const [, listed] = await Promise.all([
      start(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), ...options, ...files.map(({ name }) => name)], { cwd: folder }),
      start(process.execPath, [join(root, "node_modules/@playwright/test/cli.js"), "test", "--list", "--reporter=list", "--config", "understudy.config.ts"], { cwd: folder }),
    ]);
    expect(listed.stdout).toContain("Total: 14 tests in 1 file");
  });
}

test("a name with nothing usable in it still makes a file name", async () => {
  expect(starterFiles({ ...answers, app: "../../店" })[0]!.name).toBe("app.understudy.ts");
  expect(starterFiles({ ...answers, app: "../My Shop!" })[0]!.name).toBe("my-shop.understudy.ts");
});

test("looking at a project's tests during a run doesn't lose what went wrong in it", async () => {
  const folder = await newFolder();
  await symlink(fileURLToPath(new URL("../../../node_modules", import.meta.url)), join(folder, "node_modules"));
  await writeFile(join(folder, "package.json"), '{ "type": "module" }');
  // An app that stops at once, so nothing can be played.
  for (const { name, text } of starterFiles({ ...answers, address: "http://localhost:9", start: "node --eval 0" })) await writeFile(join(folder, name), text);
  const runner = new Runner(() => undefined);
  await runner.list(folder);
  await Promise.all([runner.run([folder], {}), runner.list(folder)]);
  expect(runner.learned.get(idOf(folder))).toMatchObject({ trouble: expect.stringContaining("webServer"), situations: { length: 14 } });
  await runner.list(folder);
  expect(runner.learned.get(idOf(folder))!.trouble).toBeDefined();
});
