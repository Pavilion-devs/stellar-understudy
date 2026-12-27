// What the docs say. Whatever the library knows about itself comes from the library.
import { readFileSync } from "node:fs";
import { SITUATIONS } from "../../../../packages/understudy/src/rehearsal/situations.js";
import { WALLETS } from "../../../../packages/understudy/src/understudy.js";
import { html } from "../../../../packages/understudy/ui/html.js";
import { chip, mark, WORDS } from "../../../../packages/understudy/ui/parts.js";
import { SCENES } from "../../../../packages/understudy/ui/pictures.js";
import { COMMAND, TEA_SHOP } from "../frame.js";
import { inline, type Block, type Section } from "./blocks.js";

/** The examples are real files, so the type checker reads them too. */
const example = (name: string, shownAs = name): Block => ({
  name: shownAs,
  code: readFileSync(new URL(`./examples/${name}`, import.meta.url), "utf8").trimEnd(),
});

const [test, settings] = TEA_SHOP;

const situations = SITUATIONS.map(
  ({ number, title, about, helps }): Block => ({
    page: html`<article class="scene" id="situation-${number}">${SCENES[number]!()}<div><h3>${title}</h3><p>${about}</p><p class="helps"><b>What usually helps</b> ${inline(helps)}</p></div></article>`,
    markdown: `### ${number}. ${title}\n\n${about}\n\nWhat usually helps: ${helps}`,
  }),
);

const GRADES = [
  ["pass", "The user got through it, or was told clearly what happened."],
  ["look", "Nothing is certainly wrong, but someone should judge it. For example, the page said nothing after the user refused."],
  ["fail", "A user would be stuck, misled or left wondering here."],
  ["error", "The test never got that far. Usually a button has another name, and the message lists the buttons it did find."],
  ["skipped", "It can’t happen with this wallet, or Stellar’s test network was down."],
] as const;

const grades: Block = {
  page: html`<dl class="grades">${GRADES.map(([grade, meaning]) => html`<div><dt>${chip(grade)}</dt><dd>${meaning}</dd></div>`)}</dl>`,
  markdown: GRADES.map(([grade, meaning]) => `- ${WORDS[grade]}: ${meaning}`).join("\n"),
};

const shown = [WALLETS.freighter, WALLETS.lobstr, WALLETS.metamask];

const whoPlaysWhat: Block = {
  page: html`<div class="wide" tabindex="0" role="region" aria-label="Which wallet plays what"><table class="plays">
    <thead><tr><td></td>${shown.map(({ name }) => html`<th scope="col">${name}</th>`)}</tr></thead>
    <tbody>${SITUATIONS.map(
      ({ number, title }) => html`<tr><th scope="row">${title}</th>${shown.map(({ notPlayed }) => html`<td>${notPlayed?.[number] ? mark("skipped", "No") : mark("pass", "Yes")}</td>`)}</tr>`,
    )}</tbody>
  </table></div>`,
  markdown: [
    `| | ${shown.map(({ name }) => name).join(" | ")} |`,
    "| --- | --- | --- | --- |",
    ...SITUATIONS.map(({ number, title }) => `| ${title} | ${shown.map(({ notPlayed }) => (notPlayed?.[number] ? "no" : "yes")).join(" | ")} |`),
  ].join("\n"),
};

export const SECTIONS: Section[] = [
  {
    id: "start",
    title: "Start",
    blocks: [
      "You need Node 22.12 or newer, and an app that uses Stellar’s test network. In your app’s folder, install Understudy together with Playwright, which opens the browser for it:",
      { code: "npm install --save-dev stellar-understudy @playwright/test" },
      { code: "npx playwright install chromium" },
      "Then open it:",
      { code: COMMAND },
      {
        steps: [
          "A page opens in your browser and asks what your buttons say.",
          "Press **Save and run**. Understudy writes a test into your project and plays seven situations against your app.",
          "Open a result to see what the wallet did, what your page said, and what usually helps.",
        ],
      },
      "The same command brings you back later. All your projects and their past runs are there.",
    ],
  },
  {
    id: "test",
    title: "Your test",
    blocks: [
      "This is what Understudy writes for a tea shop with a “Connect wallet” button and a “Pay” button. It is yours to change.",
      { name: test!.name, code: test!.text.trimEnd() },
      { heading: "When one press isn’t enough" },
      "Some apps let the user pick a wallet from a list, or need a form filled in first. Add `steps` and do everything your user does. Keep `button` as well, because Understudy checks that it can be pressed again afterwards.",
      example("steps.understudy.ts", "tea-shop.understudy.ts"),
      { heading: "What you can tell it" },
      {
        terms: [
          ["`connect`", "How a user connects their wallet."],
          ["`sign`", "How a user gets to the point where the wallet asks for a signature."],
          ["`success`", "Something that shows only once it worked."],
          ["`wallet`", "`freighter`, `lobstr`, `metamask` or `varial`. Without it you get `freighter`."],
          ["`url`", "The page to open, when it isn’t the first one."],
          ["`cancel`", "The way out while your app waits. Without it, Understudy looks for a button called Cancel, Back, Close or something like it."],
          ["`words`", "What counts as an explanation, when your app isn’t in English. For example `words: { refused: /rechaz|cancel/i }`. The others are `wrongNetwork`, `emptyAccount` and `switchedAccount`."],
        ],
      },
      `Next to the test you get a small settings file, \`${settings!.name}\`. It holds your app’s address and the command that starts it.`,
    ],
  },
  {
    id: "situations",
    title: "The seven situations",
    blocks: [
      ...situations,
      { heading: "Three of them in one function" },
      "Freighter doesn’t throw when its user refuses. It hands back an `error` and an empty signature, so an app that only uses `try` and `catch` never notices. This function checks for that, for the wrong network and for a switched account:",
      example("sign.ts"),
      "The older `@stellar/freighter-api` has the same three functions.",
    ],
  },
  {
    id: "results",
    title: "What the results mean",
    blocks: [
      grades,
      "“Failed” and “Could not run” make the test fail, also in CI. “Please look” doesn’t.",
      "Your last 25 runs are kept in `.understudy` in your project. Git leaves that folder out, and nothing in it is sent anywhere.",
    ],
  },
  {
    id: "wallets",
    title: "The wallets",
    blocks: [
      "Each pretend wallet talks to your page the way the real extension does, so your app and its wallet library stay as they are. That goes for Stellar Wallets Kit too.",
      whoPlaysWhat,
      {
        terms: [
          ["Freighter", "It has been called Varial since October 2026. Both names work, and so do both of its libraries."],
          ["LOBSTR", "It never tells an app its network, or that its user switched account. Developers report that the real one signs only for the main network. Ours signs for the test network, so you can try your app before it goes live."],
          ["MetaMask", "It signs for Stellar’s main network only, and Understudy never signs there. That leaves what happens before a signature."],
        ],
      },
    ],
  },
  {
    id: "by-hand",
    title: "Be the wallet yourself",
    blocks: [
      "Open **Situations** in Understudy and press **Play it**. Your app opens in a window of its own, and every question it has for the wallet comes to you.",
      "Sign, refuse, or let it wait. You can also switch account or network while your app is in the middle of something. Close the window when you are done.",
    ],
  },
  {
    id: "own-tests",
    title: "Tests of your own",
    blocks: [
      "The seven situations are a start. For anything else, put a pretend wallet in any Playwright test and tell it what to do.",
      example("changes-mind.spec.ts"),
      "It says yes to everything until you tell it otherwise.",
      {
        terms: [
          ["`wallet.refuse(\"sign\")`", "Says no from now on. Use `\"connect\"` for the other question."],
          ["`wallet.ignore(\"sign\")`", "Leaves the question open, like a user who walked away. A later `approve` or `refuse` answers it."],
          ["`wallet.approve(\"sign\")`", "Says yes from now on."],
          ["`wallet.fund()`", "Gets free test XLM. Until then the account is brand new and empty."],
          ["`wallet.switchAccount()`", "Moves to a new account and returns its address. Give it an earlier address to go back."],
          ["`wallet.switchNetwork(\"mainnet\")`", "Puts Freighter on the wrong network, and `\"testnet\"` puts it back. The other two know only one."],
          ["`wallet.forgetSites()`", "Makes your app connect again."],
          ["`wallet.address`", "The account in use."],
          ["`wallet.waiting`", "The questions nobody has answered yet."],
          ["`wallet.calls`", "Everything your app asked for, and how each time ended."],
        ],
      },
      "`understudy(page, { wallet: \"lobstr\" })` plays another wallet. To use one account every time, pass the `secret` of a test account.",
    ],
  },
  {
    id: "ci",
    title: "Run it in CI",
    blocks: [
      "The tests are ordinary Playwright tests, so they run wherever Playwright does. No screen and no real wallet needed.",
      { code: "npx playwright test --config understudy.config.ts" },
      "This also writes `understudy-report/index.html`, one file with every result and picture in it, and `report.json` for your own scripts. On GitHub you can keep it with every run:",
      example("wallets.yml", ".github/workflows/wallets.yml"),
      "When Stellar’s test network is down, the situations are skipped, and your build stays green.",
    ],
  },
  {
    id: "command",
    title: "The command",
    blocks: [
      `Run \`${COMMAND}\` in your app’s folder. It takes three options.`,
      {
        terms: [
          ["`--port 5000`", "Opens it at another address. Without it, that is `localhost:4400`."],
          ["`--no-open`", "Leaves your browser alone and only prints the address."],
          ["`--help`", "Lists these."],
        ],
      },
    ],
  },
  {
    id: "stuck",
    title: "When it gets stuck",
    blocks: [
      {
        terms: [
          ["We could not find the button to connect", "The name in your test has to match what the page shows. The message lists the buttons it did find."],
          ["The button to sign stayed greyed out", "Your user probably fills something in first. Do that in [`steps`](#test)."],
          ["The app never asked the wallet to connect", "Most apps show a list of wallets first, so pick one in [`steps`](#test). Newer lists say Varial where older ones say Freighter."],
          ["The app never told the user it worked", "Check that `success` names something the page really shows, and give it words that aren’t there from the start."],
          ["A clear message still gets “Please look” or “Failed”", "Your app may use words we don’t know. Add them under [`words`](#test)."],
          ["Playwright’s browser isn’t installed yet", "Run `npx playwright install chromium`."],
          ["Playwright’s browser needs a few things this computer doesn’t have", "This happens on Linux. Run `npx playwright install --with-deps chromium`."],
          ["Stellar’s test network isn’t available right now", "Your app is fine. The free test network is sometimes busy or being reset, so try again in a few minutes."],
        ],
      },
    ],
  },
  {
    id: "limits",
    title: "What it can’t do",
    blocks: [
      "It doesn’t replace the real wallet. It copies what the wallets do today, and they change. Before you launch, connect a real one and sign something small.",
      "It never signs for the main network. If your app only knows that one, give it a setting for the test network.",
      "It plays browser extensions. Phone wallets, hardware wallets and passkeys are out of reach for now. We test it in Chromium only.",
    ],
  },
];
