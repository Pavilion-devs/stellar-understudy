// Fetches what is missing, plays the seven situations against both guestbooks with every wallet,
// checks that each got the grades it deserves, and opens the dashboard. With CI=1 it stops after the check.
// It runs before anything is installed, so it uses nothing but Node.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const report = fileURLToPath(new URL("../apps/guestbook/understudy-report/", import.meta.url));

const run = (command) => spawnSync(command, { cwd: root, stdio: "inherit", shell: true }).status === 0;
const must = (command, problem) => {
  if (!run(command)) stop(problem);
};
const stop = (problem) => {
  console.error(`\n${problem}`);
  process.exit(1);
};

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 12)) stop(`This needs Node 22.12 or newer, and you have ${process.versions.node}.`);

if (!existsSync(`${root}node_modules/.package-lock.json`)) {
  console.log("The first time, this fetches its packages and a browser of its own. That is about 350 MB.\n");
  must("npm ci --no-audit --no-fund", "The packages could not be installed. Are you online?");
}
must("npx playwright install chromium", "Playwright’s browser could not be installed. Are you online?");
must("npm run build --silent --workspace stellar-understudy", "Understudy could not be built.");

console.log("\nPlaying up to seven situations against two guestbooks, with three wallets, on Stellar’s test network.");
console.log("This takes about a minute.\n");
rmSync(report, { recursive: true, force: true });
// The careless guestbook is meant to fail, so ignore the exit code and look at the grades below.
run("npm test --silent --workspace guestbook -- --reporter=stellar-understudy/reporter");
if (!existsSync(`${report}report.json`)) stop("The rehearsal stopped before it could write its results.");

const results = JSON.parse(readFileSync(`${report}report.json`, "utf8"));
/** The situations that can happen with each wallet. */
const PLAYED = { Freighter: [1, 2, 3, 4, 5, 6, 7], MetaMask: [2, 4], LOBSTR: [1, 2, 3, 5, 6] };
const EXPECTED = 2 * 3 * 7;

const [{ reason: problem } = {}] = results;
if (problem && results.every(({ status, reason }) => status === "error" && reason === problem)) stop(problem);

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
