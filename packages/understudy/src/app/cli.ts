#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { addFolder, idOf, knownFolders } from "./projects.js";
import { Dashboard } from "./server.js";

const HELP = `Understudy plays Stellar wallets that misbehave, and shows how your app copes.

Run it in your app's folder:

  npx stellar-understudy

It opens a dashboard in your browser. Your code and your results stay on your computer.

  --port <number>  Where to serve it. Default: 4400.
  --no-open        Don't open the browser.
  --help           Show this.
`;

const { values } = parseArgs({
  options: { port: { type: "string", default: "4400" }, open: { type: "boolean", default: true }, help: { type: "boolean", short: "h" } },
  allowNegative: true,
});

if (values.help) {
  console.log(HELP);
  process.exit();
}
const port = Number(values.port);
if (!Number.isInteger(port) || port < 0 || port > 65_535) stop(`${values.port} is not a port.`);

const folder = realpathSync(process.cwd());
const inProject = existsSync(join(folder, "package.json"));
const isNew = inProject && (await addFolder(folder));
if (!inProject && (await knownFolders()).length === 0) stop("There is no package.json here. Run this in your app’s folder.");

const dashboard = new Dashboard();
try {
  await dashboard.open(port);
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
  if (await isUnderstudy(port)) {
    // The one that is already open notices the new project by itself.
    show(`http://localhost:${port}`);
    console.log(`Understudy is already open at http://localhost:${port}`);
    process.exit();
  }
  await dashboard.open(0);
  console.log(`Something else is using port ${port}.`);
}
show(dashboard.address);
console.log(`Understudy is open at ${dashboard.address}`);
console.log("Press Ctrl+C to stop.");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void dashboard.close().then(() => process.exit()));
}

async function isUnderstudy(port: number): Promise<boolean> {
  const response = await fetch(`http://127.0.0.1:${port}/api/hello`, { signal: AbortSignal.timeout(2_000) }).catch(() => undefined);
  const answer = await response?.json().catch(() => undefined);
  return (answer as { understudy?: boolean } | undefined)?.understudy === true;
}

function show(address: string): void {
  if (!values.open) return;
  const [opener, ...options] = { darwin: ["open"], win32: ["cmd", "/c", "start", ""] }[process.platform as string] ?? ["xdg-open"];
  spawn(opener!, [...options, isNew ? `${address}/#overview?project=${idOf(folder)}` : address], { detached: true, stdio: "ignore" })
    .on("error", () => undefined) // no way to open it here, and its address is printed as well
    .unref();
}

function stop(problem: string): never {
  console.error(problem);
  process.exit(1);
}
