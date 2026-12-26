import type { State } from "../../src/app/state.js";
import type { Line } from "../../src/rehearsal/result.js";
import { icon } from "../icons.js";
import { html, type Html } from "../html.js";
import { appsOf, findApp, inSituation, joined, longName, NUMBERS, problemsOf, shownFor, wantedFor, when, type App, type Situation } from "../model.js";
import { action, chip, mark, runButton, tabs } from "../parts.js";
import { to, type Route } from "../route.js";

export const ZOOMS = 4;

/** Which situation the address points at. Whatever it leaves out, we choose: the first problem, with a wallet that has it. */
export function pick(state: State, route: Route): { apps: App[]; app: App; situation: Situation } | undefined {
  const apps = appsOf(state, route.run);
  const app = findApp(apps, route.project, route.app) ?? undefined;
  if (!app) return undefined;
  const number = route.number ?? problemsOf(app)[0]?.number ?? app.situations[0]!.number;
  const choices = inSituation(app, number);
  const situation =
    choices.find(({ wallet }) => wallet === route.wallet) ??
    choices.find(({ shown }) => shown === shownFor(app, number)) ??
    choices[0] ??
    app.situations[0]!;
  return { apps, app, situation };
}

/** The order of the list, which the arrows follow too. */
function inOrder(app: App): number[] {
  const problems = problemsOf(app).map(({ number }) => number);
  return [...problems, ...NUMBERS.filter((number) => !problems.includes(number) && inSituation(app, number).length > 0)];
}

export function results(state: State, route: Route, zoom: number): Html {
  const picked = pick(state, route);
  if (!picked) {
    return html`<div class="head"><div><h1>No results yet</h1><p>They show up here after the first run.</p></div><a class="go" href="${to({ page: "overview" })}">Go to the overview</a></div>`;
  }
  const { apps, app, situation } = picked;
  const here: Route = { page: "results", project: app.project.id, app: app.name, ...(route.run && { run: route.run }) };
  return html`<div class="desk">
    ${list(apps, app, situation, here)}
    ${storyOf(app, situation, here)}
    ${picture(state, app, situation, here, zoom)}
  </div>`;
}

function list(apps: App[], app: App, now: Situation, here: Route): Html {
  const problems = problemsOf(app);
  const toFix = problems.filter(({ status }) => status !== "error").map(({ number }) => number);
  const stuck = problems.filter(({ status }) => status === "error").map(({ number }) => number);
  const rest = inOrder(app).filter((number) => !problems.some((problem) => problem.number === number));
  const run = here.run && app.project.runs.find(({ id }) => id === here.run);
  const item = (number: number) => {
    const shown = shownFor(app, number);
    const all = inSituation(app, number);
    const wallets = all.filter((each) => each.shown === shown).map(({ wallet }) => wallet);
    return html`<a class="item" href="${to({ ...here, number })}" ${number === now.number && html`aria-current="true"`}>${mark(shown)}<span><b>${all[0]!.title}</b><small>${joined(wallets)}</small></span></a>`;
  };
  return html`<nav class="side" aria-label="Situations in this app">
    <div class="picker"><select aria-label="App" data-change="go">${apps.map(
      (each) => html`<option value="${to({ page: "results", project: each.project.id, app: each.name, ...(here.run && { run: here.run }) })}" ${each === app && html`selected`}>${longName(each, apps)}</option>`,
    )}</select>${icon("down")}</div>
    ${run && html`<p class="past">Run from ${when(run.date)}. <a href="${to({ page: "results", project: app.project.id, app: app.name })}">Show the latest</a></p>`}
    ${toFix.length > 0 && html`<h2>To fix</h2><div class="items">${toFix.map(item)}</div>`}
    ${stuck.length > 0 && html`<h2>Could not run</h2><div class="items">${stuck.map(item)}</div>`}
    ${rest.length > 0 && html`<h2>${problems.length > 0 ? "The rest" : "All situations"}</h2><div class="items">${rest.map(item)}</div>`}
  </nav>`;
}

function storyOf(app: App, situation: Situation, here: Route): Html {
  const { number, wallet, title, about, helps, note, latest } = situation;
  const troubled = latest?.status === "fail" || latest?.status === "look";
  return html`<article class="story">
    <div><h1>${title}</h1><p class="soft">${about}</p></div>
    ${app.wallets.length > 1 && tabs("Wallet", app.wallets.map((name) => ({ text: name, href: to({ ...here, number, wallet: name }), chosen: name === wallet })), "grey")}
    ${latest ? happened(situation) : html`<p>${situation.notPlayed ?? "This hasn’t been played yet."}</p>`}
    ${troubled && html`<section class="help"><h2>What usually helps</h2><p>${helps}</p></section>`}
    ${latest?.transaction && html`<p><a href="${latest.transaction}" target="_blank" rel="noreferrer">See the transaction on Stellar</a></p>`}
    ${note && latest?.status !== "skipped" && html`<p class="soft small">${note}</p>`}
  </article>`;
}

function happened({ latest }: Situation): Html {
  const { status, story, checks, reason } = latest!;
  if (status === "skipped") return html`<p>${reason}</p>`;
  return html`
    ${reason && html`<section><h2>Why it could not run</h2><p class="reason">${reason}</p><p class="soft">This is usually the test and not your app. Check the button names in your test file, and add <code>steps</code> if the user fills something in first.</p></section>`}
    ${story && html`<section><h2>What happened</h2><ol class="talk">${story.map(line)}</ol></section>`}
    ${checks.length > 0 && html`<section><h2>What we checked</h2><ul class="checks">${checks.map(({ grade, text }) => html`<li>${mark(grade)}<span>${text}</span></li>`)}</ul></section>`}`;
}

function line({ who, text, quote }: Line): Html {
  const said = quote === undefined ? undefined : quote ? html`<span class="bubble">${quote}</span>` : html`<span class="bubble silent">Nothing</span>`;
  return html`<li><span class="who ${who}">${icon(who)}</span><div><p>${text}</p>${said}</div></li>`;
}

function picture(state: State, app: App, situation: Situation, here: Route, zoom: number): Html {
  const { wallet, number, title, shown, latest } = situation;
  const order = inOrder(app);
  const step = (by: number) => to({ ...here, number: order[(order.indexOf(number) + by + order.length) % order.length]! });
  const file = latest?.picture;
  const source = file?.startsWith("data:") ? file : `/pictures/${app.project.id}/${latest?.run}/${file}`;
  const possible = shown !== "skipped" || !situation.notPlayed;
  return html`<section class="shot">
    <header><h2>What the user saw</h2>${possible && !here.run && runButton(state, wantedFor(situation, app.project), !latest)}</header>
    <div class="view">${file
      ? html`<div class="window"><div class="address"><i></i><i></i><i></i><span>${addressOf(latest?.page)}</span></div><div class="scroll zoom-${zoom}" tabindex="0" role="group" aria-label="The page, which you can scroll"><img src="${source}" alt="${app.name} at the end of “${title}”"></div></div>
        <div class="zoom"><button class="round white" data-do="${action("zoom", 1)}" aria-label="Zoom in" ${zoom === ZOOMS - 1 && html`disabled`}>${icon("plus")}</button><button class="round white" data-do="${action("zoom", -1)}" aria-label="Zoom out" ${zoom === 0 && html`disabled`}>${icon("minus")}</button></div>`
      : html`<p class="blank">${possible ? "There is no picture yet." : "There is no picture, because this can’t happen with this wallet."}</p>`}</div>
    <footer><div><b>${wallet}</b>${chip(shown)}</div><div><a class="round" href="${step(-1)}" aria-label="Previous situation">${icon("left")}</a><a class="round" href="${step(1)}" aria-label="Next situation">${icon("right")}</a></div></footer>
  </section>`;
}

const addressOf = (page = "") => page.replace(/^https?:\/\//, "").replace(/\/$/, "");
