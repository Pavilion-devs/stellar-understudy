// What past runs add up to. The dashboard's pages use this too, so nothing here may need Node.
import type { Billing, Result, Status } from "../rehearsal/result.js";

/** One situation as it went in one run. */
export type Played = Billing & Result & {
  /** The name of the picture in the run's folder, or a whole `data:` address. */
  picture?: string;
};

export interface Run {
  id: string;
  /** When it ended, as an ISO date. */
  date: string;
  played: Played[];
}

/** The latest result of a situation, and the run it comes from. */
export type Latest = Played & { run: string };

export const sameSituation = (a: Billing, b: Billing) => a.app === b.app && a.wallet === b.wallet && a.number === b.number;

const WORST_FIRST: Status[] = ["fail", "error", "look", "pass", "skipped"];
export const worst = (statuses: Status[]): Status | undefined => WORST_FIRST.find((status) => statuses.includes(status));

/** Whether someone should do something about it. */
export const isProblem = ({ status }: { status: Status }) => status === "fail" || status === "error" || status === "look";

/**
 * The newest result for every situation. `runs` start with the newest. A project tested in several
 * browsers plays the same situation more than once in a run, and then the worst one counts.
 */
export function latestOf(runs: Run[]): Latest[] {
  const found: Latest[] = [];
  for (const run of runs) {
    const earlier = found.length;
    for (const played of run.played) {
      const index = found.findIndex((each) => sameSituation(each, played));
      if (index === -1) found.push({ ...played, run: run.id });
      else if (index >= earlier && worst([found[index]!.status, played.status]) !== found[index]!.status) found[index] = { ...played, run: run.id };
    }
  }
  return found;
}

export interface Change {
  /** Whether these situations were ever played before. */
  first: boolean;
  fixed: Played[];
  broken: Played[];
}

/** What a run changed, compared with everything known before it. */
export function changesIn(runs: Run[], id: string): Change {
  const index = runs.findIndex((run) => run.id === id);
  const before = latestOf(runs.slice(index + 1));
  const now = latestOf(runs.slice(index, index + 1));
  const change: Change = { first: true, fixed: [], broken: [] };
  for (const played of now) {
    const earlier = before.find((each) => sameSituation(each, played));
    if (!earlier) continue;
    change.first = false;
    if (isProblem(earlier) && played.status === "pass") change.fixed.push(played);
    if (earlier.status === "pass" && isProblem(played)) change.broken.push(played);
  }
  return change;
}
