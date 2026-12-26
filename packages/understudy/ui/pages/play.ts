import type { State } from "../../src/app/state.js";
import type { InHand, Order } from "../../src/rehearsal/by-hand.js";
import type { WalletCall } from "../../src/stand-in.js";
import { icon } from "../icons.js";
import { html, type Html } from "../html.js";
import { action, mark, troubles } from "../parts.js";
import { PICTURES, SCENES } from "../pictures.js";
import { to } from "../route.js";

const WHAT_TO_DO: Record<number, string> = {
  1: "Connect and sign in your app, and say yes here each time.",
  2: "Press the connect button in your app, then refuse here.",
  3: "Connect in your app and start a signature, then refuse here.",
  4: "This wallet is set to Stellar’s main network. Connect, and try to sign.",
  5: "Start a signature in your app, and don’t answer here. Can you still get out?",
  6: "This account has no XLM. Connect, and try to sign.",
  7: "Connect in your app, then switch to another account here.",
};

const NETWORKS = { testnet: "the test network", mainnet: "the main network" };

const press = (order: Order, text: string, style = "go") => html`<button class="${style}" data-do="${action("order", order)}">${text}</button>`;

export function play(state: State): Html {
  const { busy } = state;
  if (busy?.doing !== "play") {
    return html`<div class="alone">${PICTURES.quiet()}<h1>Nobody is playing</h1><p>Pick a situation, and your app opens in a window of its own.</p><a class="go" href="${to({ page: "situations" })}">See the situations</a></div>${troubles(state)}`;
  }
  const { wallet = "your wallet", number = 1, app } = busy.wanted;
  const stop = html`<button class="go dark" data-do="stop">${icon("stop")}Stop playing</button>`;
  if (!busy.hand) {
    return html`<div class="alone">${SCENES[number]!()}<h1>Opening ${app}</h1><p>It opens in a window of its own. Keep this page next to it.</p><p class="standby" role="status">${icon("wait")}This takes a few seconds</p>${stop}</div>`;
  }
  return html`
    <div class="head"><div><h1>You are ${wallet}</h1><p>${WHAT_TO_DO[number]}</p></div>${stop}</div>
    <div class="hand">${asks(busy.hand)}${purse(busy.hand)}${record(busy.hand)}</div>`;
}

/** The wallet's own window: whatever the app wants, and the answers. */
function asks({ waiting, calls }: InHand): Html {
  const [question] = waiting;
  if (!question) return html`<section class="panel asks" aria-live="polite">${PICTURES.quiet()}<h2>Your app isn’t asking for anything</h2><p class="soft">Use it in the other window. Its questions show up here.</p></section>`;
  const call = calls.findLast((each) => each.outcome === "pending");
  const what = question === "connect" ? "wants to connect" : "wants a signature";
  return html`<section class="panel asks" aria-live="polite">${question === "connect" ? SCENES[2]!() : PICTURES.play()}<h2>Your app ${what}</h2>
    <p class="soft">${call?.origin.replace(/^https?:\/\//, "")} is waiting for an answer. Leave it waiting, if you like.</p>
    <div class="answers">${press({ do: "refuse", question }, "Refuse", "go dark")}${press({ do: "approve", question }, question === "connect" ? "Connect" : "Sign")}</div></section>`;
}

function purse({ address, network, networks, funded }: InHand): Html {
  const other = network === "testnet" ? "mainnet" : "testnet";
  const xlm = { yes: "It has test XLM.", asking: "Asking for test XLM.", no: "It has no XLM." }[funded];
  return html`<section class="panel purse"><h2>The wallet</h2>
    <dl>
      <div><dt>Account</dt><dd><code title="${address}">${short(address)}</code> ${xlm}</dd>${press({ do: "switchAccount" }, "Switch account", "quiet")}${funded === "no" && press({ do: "fund" }, "Add test XLM", "quiet")}</div>
      <div><dt>Network</dt><dd>It is on ${NETWORKS[network]}.</dd>${networks.length > 1 && press({ do: "switchNetwork" }, `Use ${NETWORKS[other]}`, "quiet")}</div>
    </dl></section>`;
}

const ASKED: Record<WalletCall["method"], string> = {
  connect: "Your app asked to connect",
  signTransaction: "Your app asked to sign a transaction",
  signAuthEntry: "Your app asked to sign a permission",
  signMessage: "Your app asked to sign a message",
  disconnect: "Your app disconnected",
};

function record({ calls }: InHand): Html {
  const marks = { approved: mark("pass", "Allowed."), refused: mark("fail", "Refused."), pending: mark("playing", "Waiting.") };
  return html`<section class="panel"><h2>What happened</h2>${calls.length === 0
    ? html`<p class="soft">Nothing yet.</p>`
    : html`<ul class="checks">${calls.map(
        ({ method, outcome, account, reason }) =>
          html`<li>${marks[outcome]}<span>${ASKED[method]}${account && html` with <code title="${account}">${short(account)}</code>`}${reason && html`<small>${reason}</small>`}</span></li>`,
      )}</ul>`}</section>`;
}

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
