// What the page knows, and what follows from it.
import { changesIn, isProblem, latestOf, sameSituation, worst, type Latest, type Run } from "../src/app/history.js";
import type { Project, State, Wanted } from "../src/app/state.js";
import type { Billing, Status } from "../src/rehearsal/result.js";

/** `playing` is right now, and `waiting` has never been played. */
export type Shown = Status | "playing" | "waiting";

export type Situation = Billing & { shown: Shown; latest?: Latest };

export interface App {
  project: Project;
  name: string;
  wallets: string[];
  situations: Situation[];
}

export const NUMBERS = [1, 2, 3, 4, 5, 6, 7];

/** Every app in every project, with the newest results, or with those of one run. */
export function appsOf(state: State, runId?: string): App[] {
  return state.projects.flatMap((project) => {
    const runs = runId ? project.runs.filter(({ id }) => id === runId) : project.runs;
    const results = latestOf(runs);
    const listed = runId ? results : (project.situations ?? results);
    const situations = listed.map((billing): Situation => {
      const latest = results.find((each) => sameSituation(each, billing));
      const live = runId ? undefined : shownNow(state, project, billing);
      return { ...(latest ?? billing), shown: live ?? latest?.status ?? (billing.notPlayed ? "skipped" : "waiting"), ...(latest && { latest }) };
    });
    return [...Map.groupBy(situations, ({ app }) => app)].map(([name, own]) => ({
      project,
      name,
      wallets: [...new Set(own.map(({ wallet }) => wallet))],
      situations: own,
    }));
  });
}

/** How it is going in the run that is on right now, if it is part of that. */
function shownNow({ busy }: State, project: Project, billing: Billing): Shown | undefined {
  if (busy?.doing !== "run") return undefined;
  const here = (each: Billing & { project: string }) => each.project === project.id && sameSituation(each, billing);
  return busy.played.find(here)?.status ?? (busy.playing.some(here) ? "playing" : undefined);
}

export const findApp = (apps: App[], project: string | undefined, name: string | undefined) =>
  apps.find((app) => app.name === name && (!project || app.project.id === project)) ?? apps[0];

/** With its project's name, when another project has an app that is called the same. */
export const longName = (app: App, apps: App[]) => (apps.some((each) => each !== app && each.name === app.name) ? `${app.name} in ${app.project.name}` : app.name);

export const inSituation = (app: App, number: number) => app.situations.filter((each) => each.number === number);

/** What to show for a situation when its wallets are taken together. */
export function shownFor(app: App, number: number): Shown {
  const all = inSituation(app, number).map(({ shown }) => shown);
  if (all.includes("playing")) return "playing";
  const statuses = all.filter((shown): shown is Status => shown !== "waiting" && shown !== "playing");
  const found = worst(statuses);
  return found === undefined || (found === "skipped" && all.includes("waiting")) ? "waiting" : found;
}

/** The situations somebody should look into, the certain failures first. */
export function problemsOf(app: App): { number: number; status: Status }[] {
  const order: Status[] = ["fail", "error", "look"];
  return NUMBERS.flatMap((number) => {
    const status = worst(inSituation(app, number).flatMap(({ latest }) => (latest && isProblem(latest) ? [latest.status] : [])));
    return status ? [{ number, status }] : [];
  }).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
}

export interface Tally {
  toFix: number;
  toCheck: number;
  notRun: number;
  played: number;
  wrong: number;
}

export function tally(apps: App[]): Tally {
  const problems = apps.flatMap(problemsOf);
  const results = apps.flatMap(({ situations }) => situations.flatMap(({ latest }) => latest ?? []));
  const count = (status: Status) => problems.filter((problem) => problem.status === status).length;
  return {
    toFix: count("fail"),
    toCheck: count("look"),
    notRun: count("error"),
    played: results.filter(({ status }) => status !== "skipped" && status !== "error").length,
    wrong: results.filter(({ status }) => status === "fail").length,
  };
}

/** The same few words for a result everywhere: on an app, and on a run. */
export function verdict({ toFix, toCheck, notRun, played }: Tally): { shown: Shown; text: string } {
  if (toFix > 0) return { shown: "fail", text: `${toFix} to fix` };
  if (toCheck > 0) return { shown: "look", text: `${toCheck} to check` };
  if (notRun > 0) return { shown: "error", text: "Could not run" };
  if (played > 0) return { shown: "pass", text: "Working" };
  return { shown: "waiting", text: "Not played yet" };
}

export interface PastRun {
  project: Project;
  run: Run;
  apps: App[];
  change: string;
}

export function pastRuns(state: State): PastRun[] {
  return state.projects
    .flatMap((project) => project.runs.map((run): PastRun => ({ project, run, apps: appsOf({ projects: [project] }, run.id), change: changeText(project, run) })))
    .sort((a, b) => b.run.date.localeCompare(a.run.date));
}

function changeText(project: Project, run: Run): string {
  const { first, fixed, broken } = changesIn(project.runs, run.id);
  if (first) return "First run";
  const count = (all: Billing[]) => new Set(all.map(({ app, number }) => `${app} ${number}`)).size;
  const parts = [broken.length > 0 && several(count(broken), "new problem"), fixed.length > 0 && `${several(count(fixed), "problem")} fixed`].filter(Boolean);
  return parts.join(", ") || "Nothing changed";
}

export const several = (count: number, thing: string) => `${count} ${thing}${count === 1 ? "" : "s"}`;

export const joined = (names: string[]) => new Intl.ListFormat("en").format(names);

/** Such as "today at 13:07", or "26 December at 13:07". */
export function when(date: string, capital = false): string {
  const then = new Date(date);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000);
  const time = then.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const day = days === 0 ? "today" : days === 1 ? "yesterday" : then.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return `${capital ? day[0]!.toUpperCase() + day.slice(1) : day} at ${time}`;
}

/** What is played when someone presses the button on this page. */
export const wantedFor = ({ app, wallet, number }: Billing, project: Project): Wanted => ({ project: project.id, app, wallet, number });
