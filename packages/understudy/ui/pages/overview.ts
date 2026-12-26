import type { Project, State } from "../../src/app/state.js";
import { icon } from "../icons.js";
import { html, type Html } from "../html.js";
import { appsOf, inSituation, joined, NUMBERS, problemsOf, several, shownFor, tally, verdict, when, type App } from "../model.js";
import { action, chip, chipBody, runButton, troubles, WORDS } from "../parts.js";
import { PICTURES } from "../pictures.js";
import { to } from "../route.js";

export interface Look {
  /** Which rows are open. Until someone decides, the first app with a problem is. */
  open: Map<string, boolean>;
  show: "all" | "problems" | "working";
}

const keyOf = (app: App) => `${app.project.id} ${app.name}`;

export function overview(state: State, look: Look): Html {
  const apps = appsOf(state);
  const lastRun = state.projects.flatMap(({ runs }) => runs[0]?.date ?? []).sort().at(-1);
  const inTrouble = (app: App) => problemsOf(app).length > 0;
  const isWorking = (app: App) => verdict(tally([app])).shown === "pass";
  const troubled = apps.find(inTrouble) ?? apps[0];
  const shown = apps.filter({ all: () => true, problems: inTrouble, working: isWorking }[look.show]);
  const unready = state.projects.filter(({ situations, runs }) => runs.length === 0 && !situations?.length);
  const filter = (show: Look["show"], text: string, count: number) =>
    html`<button data-do="${action("show", show)}" aria-pressed="${look.show === show}">${text} ${count}</button>`;

  return html`
    <div class="head"><div><h1>${headline(state, apps)}</h1><p>${summary(state, apps, lastRun)}</p></div>${apps.length > 0 && runButton(state, {}, !lastRun)}</div>
    ${troubles(state)}
    ${!state.readOnly && quickActions(apps)}
    <section class="rows" aria-labelledby="apps">
      <div class="between"><h2 id="apps">Your apps</h2>${apps.length > 1 && lastRun &&
      html`<div class="tabs" role="group" aria-label="Show">${filter("all", "All", apps.length)}${filter("problems", "To fix", apps.filter(inTrouble).length)}${filter("working", "Working", apps.filter(isWorking).length)}</div>`}</div>
      <div class="columns" aria-hidden="true"><span></span><span>App</span><span>Wallets</span><span>Last run</span><span>Result</span></div>
      ${shown.map((app) => row(app, look.open.get(keyOf(app)) ?? app === troubled, state.projects.length > 1 && app.project.name !== app.name))}
      ${shown.length === 0 && apps.length > 0 && html`<p class="empty">${look.show === "problems" ? "No app has a problem." : "No app is without problems yet."}</p>`}
      ${look.show === "all" && unready.map(notReady)}
    </section>`;
}

function headline({ busy }: State, apps: App[]): string {
  if (busy?.doing === "run") return "Playing your apps";
  const { toFix, toCheck, notRun, played } = tally(apps);
  if (toFix > 0) return `${several(toFix, "problem")} to fix`;
  if (toCheck > 0) return `${several(toCheck, "thing")} to check`;
  if (notRun > 0) return "Something could not run";
  return played > 0 ? "Everything works" : "Ready for the first run";
}

function summary({ busy }: State, apps: App[], lastRun: string | undefined): string {
  if (busy?.doing === "run") return "Results show up below as they come in.";
  if (apps.length === 0) return "Set up an app to get started.";
  if (!lastRun) return "Press “Run it” to play seven things that real wallet users do.";
  const { played, wrong } = tally(apps);
  if (played === 0) return `Open a result to see why. Last run ${when(lastRun)}.`;
  const result = wrong > 0 ? `${wrong} of the ${played} situations we played went wrong.` : `Your app coped with ${played === 1 ? "the one situation" : `all ${played} situations`} we played.`;
  return `${result} Last run ${when(lastRun)}.`;
}

function quickActions(apps: App[]): Html {
  const app = apps.find((each) => problemsOf(each).length > 0);
  const first = app && problemsOf(app)[0]!;
  const card = (href: string, picture: Html, title: string, text: string) => html`<a class="card" href="${href}">${picture}<b>${title}</b><span>${text}</span></a>`;
  return html`<section class="cards" aria-label="Quick actions">
    ${app && first
      ? card(to({ page: "results", project: app.project.id, app: app.name, number: first.number }), PICTURES.fix(), "Fix the first problem", "See what went wrong and what helps")
      : card(to({ page: "results" }), PICTURES.fix(), "See the results", "What each wallet did, and what your app said")}
    ${card(to({ page: "situations" }), PICTURES.play(), "Play a wallet yourself", "Open your app and refuse, stall or switch")}
    ${card(to({ page: "add" }), PICTURES.add(), "Add an app", "One command in its folder")}
  </section>`;
}

function row(app: App, open: boolean, withProject: boolean): Html {
  const { shown, text } = verdict(tally([app]));
  const last = app.situations.flatMap(({ latest }) => latest?.run ?? []).sort().at(-1);
  const date = app.project.runs.find(({ id }) => id === last)?.date;
  const playing = app.situations.some((each) => each.shown === "playing");
  return html`<div class="row ${open && "open"}">
    <button data-do="${action("open", [keyOf(app), !open])}" aria-expanded="${open}">
      ${icon("right")}<span class="name"><b>${app.name}</b>${withProject && html`<small>${app.project.name}</small>`}</span><span class="wide">${joined(app.wallets)}</span><span class="wide">${date ? when(date, true) : "Never"}</span>${playing ? chip("playing") : chip(shown, text)}
    </button>
    ${open && sheet(app)}
  </div>`;
}

function sheet(app: App): Html {
  const cell = (number: number, wallet: string) => {
    const found = inSituation(app, number).find((each) => each.wallet === wallet);
    if (!found) return html`<td data-wallet="${wallet}"></td>`;
    const { shown, title, notPlayed } = found;
    const quiet = shown === "skipped" || shown === "waiting";
    return html`<td data-wallet="${wallet}">${quiet && !found.latest
      ? html`<span class="chip ${shown}" title="${notPlayed}">${WORDS[shown]}</span>`
      : html`<a class="chip ${shown}" href="${to({ page: "results", project: app.project.id, app: app.name, wallet, number })}" aria-label="${WORDS[shown]}: ${title}, ${wallet}">${chipBody(shown)}</a>`}</td>`;
  };
  return html`<div class="sheet"><table>
    <thead><tr><th scope="col">Situation</th>${app.wallets.map((wallet) => html`<th scope="col">${wallet}</th>`)}</tr></thead>
    <tbody>${NUMBERS.filter((number) => inSituation(app, number).length > 0).map(
      (number) => html`<tr class="${shownFor(app, number)}"><th scope="row">${inSituation(app, number)[0]!.title}</th>${app.wallets.map((wallet) => cell(number, wallet))}</tr>`,
    )}</tbody>
  </table></div>`;
}

/** A project without a test of ours yet, or one that Playwright is still looking at. */
function notReady(project: Project): Html {
  const looking = project.situations === undefined && !project.trouble && project.needs.config && project.needs.understudy && project.needs.playwright;
  return html`<div class="row"><a href="${to({ page: "setup", project: project.id })}">${icon("right")}<span class="name"><b>${project.name}</b></span><span class="wide">${looking ? "Looking at its tests" : "Tell us which buttons to press"}</span><span class="wide">Never</span>${looking ? chip("playing", "Looking") : chip("waiting", "Set it up")}</a></div>`;
}
