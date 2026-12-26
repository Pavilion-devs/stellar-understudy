// What the page says about the seven situations, the other pretend wallets and the three real ones.
import { PIECES, SCENES } from "../../../packages/understudy/ui/pictures.js";
import { html, type Html } from "../../../packages/understudy/ui/html.js";
import { drawing } from "../../../packages/understudy/ui/icons.js";

const { INK, TEXT, LIME, PALE, words, button, stamp, person } = PIECES;

export interface Card {
  number: number;
  /** On the card itself. */
  short: string;
  /** Said by the wallet's front once the card is picked. */
  title: string;
  about: string;
  /** Drawn on a field of 124 by 64. */
  art: Html;
}

const question = (text: string) => html`${words(62, 24, text, 15)}<g class="yes">${button(64, "Yes", LIME, TEXT)}</g><g class="refuse">${button(10, "Refuse", INK, "#fff")}</g>`;

export const CARDS: Card[] = [
  {
    number: 1,
    short: "All goes well",
    title: "Everything goes well",
    about: "The user connects and signs. Both versions put a real transaction on Stellar’s test network.",
    art: html`<g class="stamp">${stamp(62, 33, 22, "pass")}</g>`,
  },
  {
    number: 2,
    short: "Won’t connect",
    title: "The user refuses to connect",
    about: "The app should say so and let the user try again.",
    art: question("Connect?"),
  },
  {
    number: 3,
    short: "Won’t sign",
    title: "The user refuses to sign",
    about: "The app should say so, send nothing, and let the user try again.",
    art: html`<path class="ink" pathLength="1" stroke-dasharray="1 2" d="M22 44c11-24 19-24 17-9s11 13 15 0 10-7 13 2 13 6 26-4" fill="none" stroke="#5f93cd" stroke-width="3.4" stroke-linecap="round"/><path class="strike" pathLength="1" stroke-dasharray="1 2" d="M16 54 108 14" stroke="#9c1820" stroke-width="4" stroke-linecap="round"/>`,
  },
  {
    number: 4,
    short: "Wrong network",
    title: "The wallet is on the wrong network",
    about: "The app should tell the user about it, and send nothing.",
    art: html`<g transform="rotate(-5 40 34)"><rect x="10" y="17" width="54" height="34" rx="10" fill="${PALE}"/>${words(35, 39, "Test", 15)}</g><g transform="rotate(5 86 34)"><g class="main"><rect x="60" y="15" width="54" height="34" rx="10" fill="${INK}"/>${words(87, 37, "Main", 15, "#fff")}</g></g>`,
  },
  {
    number: 5,
    short: "Never answers",
    title: "The wallet never answers",
    about: "The page should keep working and let the user back out.",
    art: html`${[INK, "#8898a6", "#ccd6df"].map((fill, index) => html`<circle class="dot" style="--nth:${index}" cx="${36 + index * 26}" cy="34" r="8" fill="${fill}"/>`)}`,
  },
  {
    number: 6,
    short: "Empty account",
    title: "The account is brand new and empty",
    about: "The app should explain that the account needs XLM first.",
    art: html`<g class="sum">${words(62, 43, "0 XLM", 28)}</g>`,
  },
  {
    number: 7,
    short: "Switches account",
    title: "The user switches account midway",
    about: "The app should show the new account or ask the user to connect again.",
    art: html`<g transform="translate(0 3)">${person(32, PALE, "#6d7a86")}<g class="newcomer">${person(92, INK, LIME)}</g></g><g transform="translate(51 23) scale(.92)" fill="none" stroke="${TEXT}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><g class="arrow">${drawing("right")}</g></g>`,
  },
];

export const PROJECTS = 74;

/** Counted from the code of 74 public projects on GitHub that each wrote their own fake Freighter wallet. */
export const HABITS = [
  { count: 39, tab: "Refuses", says: "39 of them can say no the way the real wallet does." },
  { count: 4, tab: "Wrong network", says: "4 of them mention the wrong network." },
  { count: 2, tab: "Switches account", says: "2 of them mention a switched account." },
  { count: 1, tab: "Empty account", says: "1 of them mentions an empty account." },
];

export const WALLETS = [
  {
    name: "Freighter",
    leather: "lime",
    refusal: "The user rejected this request.",
    plays: "Plays all seven situations, under its new name Varial too.",
  },
  {
    name: "LOBSTR",
    leather: "dark",
    refusal: "User declined access",
    plays: "Plays five. It never tells an app its network, or that its user switched account.",
  },
  {
    name: "MetaMask",
    leather: "blue",
    refusal: "User rejected the request.",
    plays: "Plays two. It signs only for the main network, and Understudy never signs there.",
  },
] as const;

export { SCENES };
