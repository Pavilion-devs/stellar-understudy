import type { Answers } from "../src/app/starter.js";
import type { State, Wanted } from "../src/app/state.js";
import type { Order } from "../src/rehearsal/by-hand.js";
import type { WalletName } from "../src/understudy.js";
import { icon, LOGO, type IconName } from "./icons.js";
import { html, type Html } from "./html.js";
import { add } from "./pages/add.js";
import { overview, type Look } from "./pages/overview.js";
import { play } from "./pages/play.js";
import { results, ZOOMS } from "./pages/results.js";
import { runs } from "./pages/runs.js";
import { firstAnswers, isComplete, setup } from "./pages/setup.js";
import { situations } from "./pages/situations.js";
import { readRoute, to, type PageName, type Route } from "./route.js";

const NAV: [PageName, string, IconName][] = [
  ["overview", "Overview", "overview"],
  ["results", "Results", "results"],
  ["runs", "Runs", "runs"],
  ["situations", "Situations", "wallet"],
];
const TITLES: Partial<Record<PageName, string>> = { play: "Playing", add: "Add an app", setup: "Set up" };

let state: State | undefined;
let route = readRoute(location.hash);
let zoom = 2;
let problem: string | undefined;
let known = new Set<string>();
const look: Look = { open: new Map(), show: "all" };
const answers = new Map<string, Answers>();

const root = document.getElementById("app")!;
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector);

// --- Drawing ---

function draw(): void {
  if (!state) return;
  if (!find("main")) root.innerHTML = frame(state).text;
  for (const link of document.querySelectorAll<HTMLElement>(".bar a")) {
    if (link.dataset.page === (route.page === "play" ? "situations" : route.page)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const main = find("main")!;
  const next = pageFor(state).text;
  // Pictures are named anew every time, which on its own is no reason to draw again.
  const unnamed = (text: string) => text.replace(/wallet-\d+/g, "wallet");
  if (unnamed(next) === unnamed(main.dataset.drawn ?? "")) return;
  main.dataset.drawn = next;
  keepingPlace(main, () => (main.innerHTML = next));
  document.title = `${NAV.find(([page]) => page === route.page)?.[1] ?? TITLES[route.page]}, Understudy`;
}

function pageFor(state: State): Html {
  switch (route.page) {
    case "overview":
      return overview(state, look);
    case "results":
      return results(state, route, zoom);
    case "runs":
      return runs(state);
    case "situations":
      return situations(state, route);
    case "play":
      return play(state);
    case "add":
      return add();
    case "setup":
      return setup(state, route, answersFor(state), problem);
  }
}

const frame = ({ readOnly }: State) => html`
  <header class="top">
    <a class="brand" href="${to({ page: "overview" })}">${LOGO}Understudy</a>
    <nav class="bar" aria-label="Pages">${NAV.slice(0, readOnly ? 2 : NAV.length).map(
      ([page, name, picture]) => html`<a href="${to({ page })}" data-page="${page}" aria-label="${name}"><span class="dot">${icon(picture)}</span><span class="name"><span>${name}</span></span></a>`,
    )}</nav>
    <div class="right">${!readOnly && html`<a class="round" href="${to({ page: "add" })}" aria-label="Add an app" title="Add an app">${icon("plus")}</a>`}</div>
  </header>
  <main tabindex="-1"></main>`;

/** Replace what is on the page, and put the keyboard's place and the scrolling back where they were. */
function keepingPlace(main: HTMLElement, change: () => void): void {
  const active = document.activeElement instanceof HTMLElement && main.contains(document.activeElement) ? document.activeElement : undefined;
  const names = ["id", "data-do", "href", "data-change"].flatMap((name) => {
    const value = active?.getAttribute(name);
    return value ? [`[${name}="${CSS.escape(value)}"]`] : [];
  });
  const place = active instanceof HTMLInputElement && active.type === "text" ? [active.selectionStart, active.selectionEnd] : undefined;
  const scrolled = [...main.querySelectorAll(".items, .code")].map(({ scrollLeft, scrollTop }) => [scrollLeft, scrollTop]);
  const seen = main.querySelector(".scroll");
  const middle = seen ? (seen.scrollLeft + seen.clientWidth / 2) / seen.scrollWidth : 0.5; // most pages keep their content there
  const down = seen?.scrollTop ?? 0;
  change();
  for (const [index, element] of [...main.querySelectorAll(".items, .code")].entries()) element.scrollTo(...((scrolled[index] ?? [0, 0]) as [number, number]));
  const shown = main.querySelector(".scroll");
  shown?.scrollTo(middle * shown.scrollWidth - shown.clientWidth / 2, down);
  if (!active) return;
  const again = names[0] ? main.querySelector<HTMLElement>(names[0]) : null;
  (again ?? main).focus({ preventScroll: true });
  if (place && again instanceof HTMLInputElement) again.setSelectionRange(...(place as [number, number]));
}

// --- Moving around ---

function arrive(): void {
  const before = route;
  route = readRoute(location.hash);
  if (before.page === route.page) {
    if (before.number !== route.number || before.app !== route.app) zoom = 2;
    return draw();
  }
  problem = undefined;
  known = new Set(state?.projects.map(({ id }) => id));
  draw();
  const main = find("main");
  main?.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: calm.matches ? 0 : 280, easing: "ease-out" });
  main?.focus({ preventScroll: true });
  scrollTo(0, 0);
}

const calm = matchMedia("(prefers-reduced-motion: reduce)");

const go = (route: Route) => (location.hash = to(route));

function learn(news: State): void {
  const before = state;
  state = news;
  const { busy, projects } = news;
  if (busy?.doing === "play" && before?.busy?.doing !== "play") go({ page: "play" });
  // Someone ran the command in another folder while this page was waiting for it.
  const added = projects.find(({ id }) => !known.has(id));
  if (route.page === "add" && known.size > 0 && added) go({ page: "overview", project: added.id });
  // A project that has just been added, or the only one there is, can only go one way from here.
  const now = readRoute(location.hash);
  const single = projects.find(({ id }) => id === now.project) ?? (projects.length === 1 ? projects[0] : undefined);
  if (now.page === "overview" && single?.runs.length === 0 && needsSetup(single)) go({ page: "setup", project: single.id });
  if (route.page === "setup" && projects.find(({ id }) => id === route.project)?.situations?.length) go({ page: "overview" });
  if (known.size === 0) known = new Set(projects.map(({ id }) => id));
  draw();
}

const needsSetup = ({ needs, situations }: State["projects"][number]) => !needs.understudy || !needs.playwright || !needs.config || situations?.length === 0;

// --- Doing things ---

async function ask(path: string, details: unknown = {}): Promise<boolean> {
  const response = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(details) }).catch(() => undefined);
  if (response?.ok) return true;
  const answer = (await response?.json().catch(() => undefined)) as { problem?: string } | undefined;
  tell(answer?.problem ?? "Understudy isn’t running any more. Start it again in your terminal.");
  return false;
}

const actions: Record<string, (details: never, button: HTMLElement) => unknown> = {
  run: (wanted: Wanted) => ask("run", wanted),
  play: (wanted: Wanted) => ask("play", wanted),
  stop: () => ask("stop"),
  order: (order: Order) => ask("order", order),
  show: (show: Look["show"]) => (look.show = show),
  open: ([app, open]: [string, boolean]) => look.open.set(app, open),
  zoom: (by: number) => (zoom = Math.max(0, Math.min(ZOOMS - 1, zoom + by))),
  copy: async (text: string, button) => {
    const copied = await navigator.clipboard.writeText(text).then(() => true, () => false);
    if (!copied) return tell("Your browser didn’t let us copy that. Select the text and copy it yourself.");
    const label = button.querySelector("span");
    if (label) label.textContent = "Copied";
    else tell("Copied");
  },
};

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-do]") : null;
  if (!button) return;
  const [, name = "", details] = /^(\S+)(?: (.+))?$/.exec(button.dataset.do!)!;
  void actions[name]?.((details === undefined ? undefined : JSON.parse(details)) as never, button);
  draw();
});

document.addEventListener("change", (event) => {
  if (event.target instanceof HTMLSelectElement && event.target.dataset.change === "go") location.hash = event.target.value;
});

function answersFor({ projects }: State): Answers {
  const project = projects.find(({ id }) => id === route.project) ?? projects[0]!;
  if (!answers.has(project.id)) answers.set(project.id, firstAnswers(project));
  return answers.get(project.id)!;
}

document.addEventListener("input", (event) => {
  if (route.page !== "setup" || !state || !(event.target instanceof HTMLInputElement)) return;
  const { name, value, checked, form } = event.target;
  const given = answersFor(state);
  if (name === "wallets") given.wallets = [...form!.querySelectorAll<HTMLInputElement>("[name=wallets]:checked")].map((box) => box.value as WalletName);
  else if (name === "picks") given.picks = checked;
  else given[name as "app"] = value;
  draw();
});

document.addEventListener("submit", async (event) => {
  event.preventDefault();
  const project = (event.target as HTMLElement).dataset.submit;
  if (!project || !state) return;
  const given = answersFor(state);
  if (!isComplete(given)) return;
  const response = await fetch("/api/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ project, answers: given }) }).catch(() => undefined);
  if (!response?.ok) {
    problem = ((await response?.json().catch(() => undefined)) as { problem?: string } | undefined)?.problem ?? "Understudy isn’t running any more. Start it again in your terminal.";
    return draw();
  }
  go({ page: "overview" });
  await ask("run", { project });
});

let telling: ReturnType<typeof setTimeout>;

/** A short message that goes away by itself. */
function tell(text: string): void {
  const toast = find(".toast") ?? document.body.appendChild(Object.assign(document.createElement("div"), { className: "toast", role: "status" }));
  toast.textContent = text;
  clearTimeout(telling);
  telling = setTimeout(() => toast.remove(), 5_000);
}

// --- Starting ---

addEventListener("hashchange", arrive);

const written = document.getElementById("state");
if (written) {
  learn(JSON.parse(written.textContent!) as State);
} else {
  const news = new EventSource("/api/news");
  news.onmessage = ({ data }) => {
    find(".gone")?.remove();
    learn(JSON.parse(data as string) as State);
  };
  news.onerror = () => {
    if (!find(".gone")) document.body.prepend(Object.assign(document.createElement("div"), { className: "gone", role: "alert", textContent: "Understudy has stopped. Start it again in your terminal, and this page carries on." }));
  };
}
