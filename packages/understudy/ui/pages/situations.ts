import type { State } from "../../src/app/state.js";
import { icon } from "../icons.js";
import { html, type Html } from "../html.js";
import { appsOf, findApp, inSituation, longName, NUMBERS, wantedFor } from "../model.js";
import { action, tabs } from "../parts.js";
import { SCENES } from "../pictures.js";
import { to, type Route } from "../route.js";

export function situations(state: State, route: Route): Html {
  const apps = appsOf(state);
  const app = findApp(apps, route.project, route.app);
  if (!app) return html`<div class="head"><div><h1>Seven things wallets do</h1><p>Set up an app first, and you can play them here. <a href="${to({ page: "overview" })}">Go to the overview</a></p></div></div>`;
  const wallet = app.wallets.find((name) => name === route.wallet) ?? app.wallets[0]!;
  const here = (changes: Partial<Route>) => to({ page: "situations", project: app.project.id, app: app.name, wallet, ...changes });

  const scene = (number: number) => {
    const found = inSituation(app, number).find((each) => each.wallet === wallet);
    if (!found) return undefined;
    const { title, about, notPlayed } = found;
    const below = notPlayed
      ? html`<p class="never">${notPlayed}</p>`
      : html`<button data-do="${action("play", wantedFor(found, app.project))}" aria-label="Play it: ${title}" ${state.busy && html`disabled`}>${icon("play")}Play it</button>`;
    return html`<article class="scene ${number === 1 && "first"}">${SCENES[number]!()}<div><h2>${title}</h2><p>${about}</p>${below}</div></article>`;
  };

  return html`
    <div class="head">
      <div><h1>Seven things wallets do</h1><p>Every run plays these for you. Press “Play it” to open your app and answer for the wallet yourself.</p></div>
      <div class="choices">
        ${apps.length > 1 &&
        html`<div class="picker"><select aria-label="App" data-change="go">${apps.map((each) => html`<option value="${to({ page: "situations", project: each.project.id, app: each.name, wallet })}" ${each === app && html`selected`}>${longName(each, apps)}</option>`)}</select>${icon("down")}</div>`}
        ${app.wallets.length > 1 && tabs("Wallet", app.wallets.map((name) => ({ text: name, href: here({ wallet: name }), chosen: name === wallet })))}
      </div>
    </div>
    <section class="scenes">${NUMBERS.map(scene)}</section>`;
}
