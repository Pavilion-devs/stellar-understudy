import type { State } from "../../src/app/state.js";
import { icon } from "../icons.js";
import { html, type Html } from "../html.js";
import { joined, pastRuns, several, tally, verdict, when, type PastRun } from "../model.js";
import { chip, runButton, troubles } from "../parts.js";
import { to } from "../route.js";

export function runs(state: State): Html {
  const past = pastRuns(state);
  return html`
    <div class="head"><div><h1>Runs</h1><p>What changed each time you tested, newest first.</p></div>${past.length > 0 && runButton(state, {})}</div>
    ${troubles(state)}
    <section class="rows">
      ${past.length === 0
        ? html`<p class="empty">Nothing has been played yet. <a href="${to({ page: "overview" })}">Start on the overview</a></p>`
        : html`<div class="columns runs" aria-hidden="true"><span>When</span><span>What ran</span><span>Since the run before</span><span>Result</span></div>`}
      ${past.map((each) => {
        const { shown, text } = verdict(tally(each.apps));
        return html`<a class="run" href="${to({ page: "results", project: each.project.id, run: each.run.id })}"><b>${when(each.run.date, true)}</b><span>${whatRan(each)}</span><span>${each.change}</span>${chip(shown, text)}${icon("right")}</a>`;
      })}
    </section>`;
}

function whatRan({ apps, run }: PastRun): string {
  const wallets = [...new Set(apps.flatMap((app) => app.wallets))];
  const names = joined(apps.map(({ name }) => name));
  if (run.played.length === 1) return `${names}, ${wallets[0]}: ${run.played[0]!.title}`;
  return `${names}, ${wallets.length === 1 ? wallets[0] : several(wallets.length, "wallet")}`;
}
