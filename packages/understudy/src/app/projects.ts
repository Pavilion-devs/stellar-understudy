// The list of project folders the dashboard shows. It is kept in the user's home folder.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import type { Needs } from "./state.js";

const home = () => process.env.UNDERSTUDY_HOME ?? join(homedir(), ".understudy");
const list = () => join(home(), "projects.json");

const CONFIGS = ["understudy", "playwright"].flatMap((name) => ["ts", "mts", "js", "mjs", "cts", "cjs"].map((end) => `${name}.config.${end}`));

export const idOf = (folder: string) => createHash("sha256").update(folder).digest("hex").slice(0, 10);

/** Folders that have since been moved or deleted are left out. */
export async function knownFolders(): Promise<string[]> {
  const text = await readFile(list(), "utf8").catch(() => "[]");
  try {
    const folders = JSON.parse(text) as string[];
    return folders.filter((folder) => existsSync(join(folder, "package.json")));
  } catch {
    return []; // damaged, and running the command in a project adds it again
  }
}

/** Returns whether it is new. */
export async function addFolder(folder: string): Promise<boolean> {
  const folders = await knownFolders();
  if (folders.includes(folder)) return false;
  await mkdir(home(), { recursive: true });
  await writeFile(list(), `${JSON.stringify([...folders, folder], null, 2)}\n`);
  return true;
}

export const configOf = (folder: string) => CONFIGS.find((name) => existsSync(join(folder, name)));

/** Find something the project itself has installed. */
export function resolveFrom(folder: string, name: string): string | undefined {
  try {
    return createRequire(join(folder, "package.json")).resolve(name);
  } catch {
    return undefined;
  }
}

interface Manifest {
  name?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/** Where popular tools serve an app while it is being built. */
const PORTS: [tool: string, port: number][] = [["next", 3000], ["astro", 4321], ["@angular/cli", 4200], ["vite", 5173]];

export async function describe(folder: string): Promise<{ name: string; needs: Needs }> {
  const text = await readFile(join(folder, "package.json"), "utf8").catch(() => "{}");
  let manifest: Manifest = {};
  try {
    manifest = JSON.parse(text) as Manifest;
  } catch {
    // Being edited right now, perhaps. The guesses below do without it.
  }
  const { name = basename(folder), scripts = {}, dependencies, devDependencies } = manifest;
  const uses = { ...dependencies, ...devDependencies };
  const script = ["dev", "start"].find((each) => scripts[each]);
  const port = PORTS.find(([tool]) => uses[tool])?.[1] ?? 3000;
  return {
    name,
    needs: {
      understudy: resolveFrom(folder, "stellar-understudy/reporter") !== undefined,
      playwright: resolveFrom(folder, "@playwright/test/cli") !== undefined,
      config: configOf(folder) !== undefined,
      start: script ? `npm run ${script}` : "",
      address: `http://localhost:${port}`,
    },
  };
}
