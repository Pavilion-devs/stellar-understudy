// Past runs live in the project's own folder, one folder each, and never leave the computer.
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Entry } from "../report/entries.js";
import type { Played, Run } from "./history.js";

export const FOLDER = ".understudy";
/** Older runs are deleted, because their pictures add up. */
const KEPT = 25;
const RUN_ID = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/;
const PICTURE = /^\d+\.png$/;

export const runsFolder = (project: string) => join(project, FOLDER, "runs");

export async function saveRun(project: string, entries: Entry[], date = new Date()): Promise<Run> {
  const id = date.toISOString().replace(/[:.]/g, "-");
  const folder = join(runsFolder(project), id);
  // Written under another name first, so that nobody ever reads half a run.
  const draft = `${folder}.part`;
  await mkdir(draft, { recursive: true });
  const played = await Promise.all(
    entries.map(async ({ screenshot, ...entry }, index): Promise<Played> => {
      if (!screenshot) return entry;
      const picture = `${index + 1}.png`;
      await writeFile(join(draft, picture), screenshot, "base64");
      return { ...entry, picture };
    }),
  );
  const run: Run = { id, date: date.toISOString(), played };
  await writeFile(join(draft, "run.json"), `${JSON.stringify(run, null, 2)}\n`);
  await writeFile(join(project, FOLDER, ".gitignore"), "*\n"); // these are for one person, not for the repository
  await rename(draft, folder);
  for (const old of (await runIds(project)).slice(KEPT)) await rm(join(runsFolder(project), old), { recursive: true, force: true });
  return run;
}

/** Newest first. */
export async function readRuns(project: string): Promise<Run[]> {
  const runs = await Promise.all(
    (await runIds(project)).map(async (id) => {
      const text = await readFile(join(runsFolder(project), id, "run.json"), "utf8").catch(() => "");
      try {
        return JSON.parse(text) as Run;
      } catch {
        return undefined; // damaged or removed by hand, and not worth stopping for
      }
    }),
  );
  return runs.filter((run) => run !== undefined);
}

export async function runIds(project: string): Promise<string[]> {
  const names = await readdir(runsFolder(project)).catch(() => []);
  return names.filter((name) => RUN_ID.test(name)).sort().reverse();
}

/** The file with this picture, or nothing when the name isn't one of ours. */
export function pictureFile(project: string, run: string, picture: string): string | undefined {
  return RUN_ID.test(run) && PICTURE.test(picture) ? join(runsFolder(project), run, picture) : undefined;
}
