// Plays the seven situations against both guestbooks with every wallet, checks that
// each got the grades it deserves, and opens the dashboard. With CI=1 it stops after the check.
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const report = fileURLToPath(new URL("../apps/guestbook/understudy-report/", import.meta.url));

const run = (command) => spawnSync(command, { cwd: root, stdio: "inherit", shell: true }).status === 0;

rmSync(report, { recursive: true, force: true });
if (!run("npm run build --silent --workspace stellar-understudy")) process.exit(1);
console.log("\nPlaying up to seven situations against two guestbooks, with three wallets, on Stellar's test network.");
console.log("This takes about a minute.\n");
// The careless guestbook is meant to fail, so ignore the exit code and look at the grades below.
run("npm test --silent --workspace guestbook -- --reporter=stellar-understudy/reporter");

const results = JSON.parse(readFileSync(`${report}report.json`, "utf8"));
/** The situations that can happen with each wallet. */
const PLAYED = { Freighter: [1, 2, 3, 4, 5, 6, 7], MetaMask: [2, 4], LOBSTR: [1, 2, 3, 5, 6] };
const EXPECTED = 2 * 3 * 7;

const surprises = results.filter(({ app, wallet, number, status }) => {
  if (!PLAYED[wallet].includes(number)) return status !== "skipped";
  return status !== (app.startsWith("Careless") && number > 1 ? "fail" : "pass");
});
for (const { app, wallet, number, title, status, reason } of surprises) {
  console.log(`Unexpected: ${app} with ${wallet}, ${number}. ${title}: ${status}${reason ? ` (${reason})` : ""}`);
}
if (results.length !== EXPECTED) console.log(`Unexpected: ${results.length} results instead of ${EXPECTED}.`);

const asExpected = surprises.length === 0 && results.length === EXPECTED;
if (asExpected) console.log("As it should be: the careless guestbook only works when nothing goes wrong, and the careful one passes everything.");

if (!process.env.CI) {
  console.log("");
  process.once("SIGINT", () => undefined); // Ctrl+C is for the dashboard, and the exit code below still counts
  spawnSync(process.execPath, [`${root}packages/understudy/dist/app/cli.js`], { cwd: `${root}apps/guestbook`, stdio: "inherit" });
}
process.exitCode = asExpected ? 0 : 1;
