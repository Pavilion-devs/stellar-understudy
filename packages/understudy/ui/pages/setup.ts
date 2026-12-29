import { starterFiles, type Answers } from "../../src/app/starter.js";
import type { Project, State } from "../../src/app/state.js";
import type { WalletName } from "../../src/understudy.js";
import { icon } from "../icons.js";
import { html, type Html } from "../html.js";
import { copyable, mark, troubles } from "../parts.js";
import { to, type Route } from "../route.js";

const WALLETS: [WalletName, string][] = [["freighter", "Freighter"], ["metamask", "MetaMask"], ["lobstr", "LOBSTR"], ["varial", "Varial"]];

export const firstAnswers = ({ name, needs }: Project): Answers => ({
  app: name,
  wallets: ["freighter"],
  connect: "Connect wallet",
  picks: false,
  sign: "",
  success: "",
  address: needs.address,
  start: needs.start,
});

export const isComplete = ({ app, wallets, connect, sign, success, address }: Answers) =>
  wallets.length > 0 && [app, connect, sign, success, address].every((answer) => answer.trim() !== "");

export function setup(state: State, route: Route, answers: Answers, problem: string | undefined): Html {
  const project = state.projects.find(({ id }) => id === route.project) ?? state.projects[0];
  if (!project) return html`<div class="alone"><h1>That project is gone</h1><a class="go" href="${to({ page: "overview" })}">Go to the overview</a></div>`;
  const { understudy, playwright } = project.needs;
  if (!understudy || !playwright) return missing(understudy, playwright);

  const field = (name: keyof Answers, label: string, hint = "", type = "text") => {
    const value = String(answers[name]);
    return html`<label class="field"><span>${label}</span>${hint && html`<small>${hint}</small>`}<input id="${name}" name="${name}" type="${type}" value="${value}" autocomplete="off" spellcheck="false"></label>`;
  };
  const [test] = starterFiles(answers);

  return html`<div class="setup">
    <form class="panel" data-submit="${project.id}">
      <div><h1>Which buttons do we press?</h1><p class="soft">Use the words your app shows. You can change everything later in the file on the right.</p></div>
      ${field("app", "What is your app called?")}
      <fieldset><legend>Which wallets does it work with?</legend><div class="ticks">${WALLETS.map(
        ([id, name]) => html`<label class="tick"><input type="checkbox" name="wallets" value="${id}" ${answers.wallets.includes(id) && html`checked`}>${name}</label>`,
      )}</div></fieldset>
      ${field("connect", "What does the button to connect say?")}
      <label class="tick alone-tick"><input type="checkbox" name="picks" ${answers.picks && html`checked`}>Then the user picks a wallet from a list</label>
      ${field("sign", "What does the button to sign say?", "For example “Pay” or “Swap”.")}
      ${field("success", "What does the page show once it worked?", "For example “Payment sent”. Use words that only show then.")}
      ${field("address", "Where does your app run?", "", "url")}
      ${field("start", "Which command starts it?", "Leave this empty if you start it yourself.")}
      <div role="alert">${problem && html`<p class="problem">${problem}</p>`}</div>
      <button class="go" ${(!isComplete(answers) || state.busy) && html`disabled`}>${icon("play")}Save and run</button>
    </form>
    <section class="shot"><header><h2>${test!.name}</h2></header><div class="view"><pre class="code" tabindex="0"><code>${test!.text}</code></pre></div><footer><span>We save this in ${project.name}, with a small settings file next to it.</span></footer></section>
  </div>${troubles(state)}`;
}

/** These tick themselves off, because the server keeps looking. */
const missing = (understudy: boolean, playwright: boolean) => html`<div class="alone">
  <h1>Two things to install</h1>
  <p>Run these in your app’s folder. This page moves on by itself.</p>
  <ol class="steps">
    <li>${mark(understudy && playwright ? "pass" : "playing")}<div><b>Understudy, and Playwright to run it</b>${copyable("npm install --save-dev stellar-understudy @playwright/test")}</div></li>
    <li>${mark("waiting")}<div><b>A browser for the tests</b>${copyable("npx playwright install chromium")}</div></li>
  </ol>
</div>`;
