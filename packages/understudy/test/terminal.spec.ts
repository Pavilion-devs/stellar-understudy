// What a developer gets who runs their rehearsals in a terminal, without the dashboard.
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const PLAYWRIGHT = createRequire(import.meta.url).resolve("@playwright/test/cli");
const SHOP = fileURLToPath(new URL("shop/", import.meta.url));

const run = (...options: string[]) =>
  new Promise<string>((done) => {
    execFile(process.execPath, [PLAYWRIGHT, "test", ...options], { env: { ...process.env, FORCE_COLOR: "0" } }, (_, stdout, stderr) => done(stdout + stderr));
  });

test("the situations belong to the file that asks for them", async () => {
  const lines = (await readFile(`${SHOP}shop.understudy.ts`, "utf8")).split("\n");
  const line = lines.findIndex((text) => text.includes("rehearse(")) + 1;
  const column = lines[line - 1]!.indexOf("rehearse(") + 1;
  const listed = await run("--config", `${SHOP}understudy.config.ts`, "--list", "shop.understudy");
  expect(listed).toContain(`shop.understudy.ts:${line}:${column} › Shop with Freighter › 1. Everything goes well`);
  expect(listed).toContain("Total: 14 tests in 1 file");
});

test("a run that can't start says why, even when our reporter is the only one", async ({}, testInfo) => {
  const config = testInfo.outputPath("understudy.config.ts");
  await writeFile(config, `export default { outputDir: "output", webServer: { command: "node --eval 0", url: "http://localhost:9" } };`);
  await writeFile(testInfo.outputPath("one.spec.ts"), `import { test } from "@playwright/test"; test("one", () => {});`);
  expect(await run("--config", config, "--reporter", "stellar-understudy/reporter")).toContain("webServer");
});
