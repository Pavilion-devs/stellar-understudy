// The pieces that several pages share.
import type { State } from "../src/app/state.js";
import { icon, type IconName } from "./icons.js";
import { html, type Html } from "./html.js";
import type { Shown } from "./model.js";

export const WORDS: Record<Shown, string> = {
  pass: "Passed",
  fail: "Failed",
  look: "Please look",
  error: "Could not run",
  skipped: "Can’t be played",
  playing: "Playing",
  waiting: "Not played yet",
};

const ICONS: Partial<Record<Shown, IconName>> = { pass: "pass", fail: "fail", look: "look", error: "error", playing: "wait" };

export const chipBody = (shown: Shown, text = WORDS[shown]) => html`${ICONS[shown] && icon(ICONS[shown])}${text}`;
export const chip = (shown: Shown, text?: string) => html`<span class="chip ${shown}">${chipBody(shown, text)}</span>`;

export const mark = (shown: Shown, text = WORDS[shown]) =>
  html`<span class="mark ${shown}">${icon(ICONS[shown] ?? "skipped")}<span class="unseen">${text}</span></span>`;

/** `action` is what happens on a click: a name from `actions.ts`, then its details as JSON. */
export const action = (name: string, details?: unknown) => (details === undefined ? name : `${name} ${JSON.stringify(details)}`);

/** Starts a run. While something is on, it shows how far that is and offers to stop it. */
export function runButton({ busy, readOnly }: State, wanted: object, first = false): Html | undefined {
  if (readOnly) return undefined;
  if (busy?.doing === "run") {
    const count = busy.total > 0 ? `${busy.played.length} of ${busy.total} played` : "Starting";
    return html`<div class="going"><span class="count" role="status">${icon("wait")}${count}</span><button class="go dark" data-do="stop">${icon("stop")}Stop</button></div>`;
  }
  return html`<button class="go" data-do="${action("run", wanted)}" ${busy && html`disabled`}>${first ? html`${icon("play")}Run it` : html`${icon("again")}Run again`}</button>`;
}

/** A choice between a few things, as links so that the back button works. */
export const tabs = (label: string, choices: { text: string; href: string; chosen: boolean }[], style = "") =>
  html`<div class="tabs ${style}" role="group" aria-label="${label}">${choices.map(
    ({ text, href, chosen }) => html`<a href="${href}" ${chosen && html`aria-current="true"`}>${text}</a>`,
  )}</div>`;

export const troubles = (state: State) =>
  state.projects.map(
    ({ trouble, name }) =>
      trouble &&
      html`<section class="trouble" role="alert"><h2>${name} could not be played</h2><p>Playwright stopped with this message:</p><pre>${trouble}</pre></section>`,
  );

export const copyable = (command: string, main = false) =>
  html`<div class="command ${main && "main"}"><code>${command}</code><button class="${main ? "go" : "round"}" data-do="${action("copy", command)}" ${!main && html`aria-label="Copy ${command}" title="Copy"`}>${icon("copy")}${main && html`<span>Copy</span>`}</button></div>`;
