// Our own picture family: a stitched wallet with something sticking out of it.
import { drawing } from "./icons.js";
import { Html, html } from "./html.js";

const LEATHER = {
  dark: { light: "#5d7a7a", deep: "#33494b", back: "#263638", thread: "#8fa9a8" },
  blue: { light: "#dcebfd", deep: "#a9cdf5", back: "#83b1e4", thread: "#5f93cd" },
  lime: { light: "#e2f465", deep: "#bcd926", back: "#93ac10", thread: "#7d930a" },
  grey: { light: "#eef2f6", deep: "#ccd6df", back: "#a7b5c1", thread: "#8898a6" },
};
const INK = "#2b2f2f";
const TEXT = "#262f2e";
const LIME = "#d4ee24";
const PALE = "#e3e9ef";
const GREY = "#d3dae0";

let drawn = 0;

function wallet(leather: keyof typeof LEATHER, inside: Html[]): Html {
  const { light, deep, back, thread } = LEATHER[leather];
  const id = `wallet-${++drawn}`; // colours and shadows are found by name, so every picture needs its own
  return html`<svg class="drawing" viewBox="0 0 240 172" aria-hidden="true">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
      <filter id="${id}-low" x="-20%" y="-10%" width="140%" height="150%"><feDropShadow dx="0" dy="9" stdDeviation="8" flood-color="${back}" flood-opacity=".38"/></filter>
      <filter id="${id}-near" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#263638" flood-opacity=".22"/></filter>
    </defs>
    <rect x="32" y="42" width="176" height="104" rx="20" fill="${back}"/>
    <g class="inside"><g filter="url(#${id}-near)">${inside}</g></g>
    <path filter="url(#${id}-low)" d="M24 92a16 16 0 0 1 16-16h160a16 16 0 0 1 16 16v44a22 22 0 0 1-22 22H46a22 22 0 0 1-22-22Z" fill="url(#${id})"/>
    <path d="M33 93a8 8 0 0 1 8-8h158a8 8 0 0 1 8 8v42a14 14 0 0 1-14 14H47a14 14 0 0 1-14-14Z" fill="none" stroke="${thread}" stroke-width="1.6" stroke-dasharray="5 4.5" stroke-linecap="round" opacity=".75"/>
    <path d="M222 100h-34a16 16 0 0 0 0 32h34a4 4 0 0 0 4-4v-24a4 4 0 0 0-4-4Z" fill="${back}"/><circle cx="190" cy="116" r="7" fill="${light}"/>
  </svg>`;
}

/** A piece of paper in the wallet. */
const slip = ([x, y]: [number, number], turn: number, width: number, on: Html | Html[], fill = "#fff") =>
  html`<g transform="translate(${x} ${y}) rotate(${turn})"><rect width="${width}" height="92" rx="9" fill="${fill}"/>${on}</g>`;

const words = (x: number, y: number, text: string, size: number, fill = TEXT) =>
  html`<text x="${x}" y="${y}" font-size="${size}" font-weight="600" fill="${fill}" text-anchor="middle" font-family="Madefor">${text}</text>`;

const lines = (y: number) => [44, 34, 40].map((width, index) => html`<rect x="12" y="${y + index * 10}" width="${width}" height="4" rx="2" fill="${GREY}"/>`);

const button = (x: number, text: string, fill: string, ink: string) =>
  html`<rect x="${x}" y="36" width="50" height="20" rx="10" fill="${fill}"/>${words(x + 25, 50, text, 11, ink)}`;

const stamp = (x: number, y: number, radius: number, kind: "pass" | "fail") => {
  const [fill, ink] = kind === "pass" ? ["#e3f0c9", "#3c5a06"] : ["#f9d5d5", "#9c1820"];
  return html`<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/><g transform="translate(${x - radius * 0.72} ${y - radius * 0.72}) scale(${radius * 0.06})" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${drawing(kind)}</g>`;
};

const person = (x: number, fill: string, ink: string) =>
  html`<circle cx="${x}" cy="31" r="16" fill="${fill}"/><g transform="translate(${x - 11} 20) scale(.9)" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round">${drawing("user")}</g>`;

const question = (text: string, turn = 0) =>
  slip([58, 14], turn, 124, [words(62, 25, text, 14), button(10, "Refuse", INK, "#fff"), button(64, "Yes", LIME, TEXT)]);

export const PICTURES = {
  fix: () => wallet("dark", [slip([50, 26], -7, 74, [stamp(20, 19, 9, "pass"), ...lines(34)]), slip([112, 14], 5, 80, [stamp(22, 21, 11, "fail"), ...lines(40)])]),
  play: () => wallet("blue", [question("Sign this?")]),
  add: () =>
    wallet("lime", [
      slip([48, 14], -3, 144, [
        html`<rect width="144" height="22" rx="9" fill="${PALE}"/><circle cx="13" cy="11" r="3.5" fill="#a9b3bc"/><circle cx="24" cy="11" r="3.5" fill="#a9b3bc"/><circle cx="72" cy="42" r="14" fill="${INK}"/><path d="M72 35v14M65 42h14" stroke="${LIME}" stroke-width="2.6" stroke-linecap="round"/>`,
      ]),
    ]),
  /** The wallet has nothing to ask at the moment. */
  quiet: () => wallet("grey", []),
};

/** One picture for each of the seven situations. */
export const SCENES: Record<number, () => Html> = {
  1: () => wallet("lime", [slip([62, 10], -3, 116, stamp(58, 33, 19, "pass"))]),
  2: () => wallet("blue", [question("Connect?", 3)]),
  3: () =>
    wallet("blue", [
      slip([58, 12], -4, 124, html`<path d="M18 40c10-22 17-22 15-8s10 12 14 0 9-6 12 2 12 5 22-3" fill="none" stroke="#5f93cd" stroke-width="3" stroke-linecap="round"/><path d="M14 50 106 16" stroke="#9c1820" stroke-width="3.5" stroke-linecap="round"/>`),
    ]),
  4: () => wallet("grey", [slip([48, 20], -6, 78, words(39, 28, "Test", 15)), slip([116, 12], 6, 78, words(39, 28, "Main", 15, "#fff"), INK)]),
  5: () => wallet("grey", [slip([62, 12], 2, 116, [INK, "#8898a6", "#ccd6df"].map((fill, index) => html`<circle cx="${36 + index * 22}" cy="32" r="6" fill="${fill}"/>`))]),
  6: () => wallet("blue", [slip([62, 12], -2, 116, words(58, 40, "0 XLM", 22))]),
  7: () => wallet("lime", [slip([48, 18], -6, 78, person(39, PALE, "#8898a6")), slip([114, 10], 6, 80, person(40, INK, LIME))]),
};

/** The pieces our pictures are made of, for pictures in other shapes. */
export const PIECES = { INK, TEXT, LIME, PALE, wallet, slip, words, button, stamp, person };
