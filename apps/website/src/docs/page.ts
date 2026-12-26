import { html, type Html } from "../../../../packages/understudy/ui/html.js";
import { icon } from "../../../../packages/understudy/ui/icons.js";
import { cloud, stitches } from "../art.js";
import { copyable, footer, header } from "../frame.js";
import { toHtml, toMarkdown } from "./blocks.js";
import { SECTIONS } from "./sections.js";

const TITLE = "How to use Understudy";

const ABOUT = "Understudy (`stellar-understudy` on npm) is a pretend Stellar wallet for Playwright tests. It refuses, stalls and switches accounts when you tell it to.";

/** The same words for a coding agent, or for anyone who likes them plain. The package carries a copy, in DOCS.md. */
export const docsAsMarkdown = (): string => {
  const text = [`# ${TITLE}`, ABOUT, ...SECTIONS.flatMap(({ title, blocks }) => [`## ${title}`, ...blocks.map(toMarkdown)])].join("\n\n");
  return `${SECTIONS.reduce((words, { id, title }) => words.replaceAll(`](#${id})`, `](#${anchor(title)})`), text)}\n`;
};

/** Where GitHub puts a heading. */
const anchor = (title: string) => title.toLowerCase().replace(/[^\w -]/g, "").replaceAll(" ", "-");

export const docs = (): Html => html`<div class="sky docs">
  ${cloud("wide", "one")}${cloud("small", "two")}
  ${header("docs")}
  <main>
    <div class="intro">
      <h1>${TITLE}</h1>
      <div><p>It is all on this page, and most people only need the first part. Would you rather leave it to your coding agent? Hand it these docs.</p>
      <button class="go dark" type="button" data-copy-page="/docs.md">${icon("copy")}<span>Copy for your agent</span></button></div>
    </div>
    <div class="desk">
      <nav class="contents" aria-label="On this page">
        <button type="button" aria-expanded="false" aria-controls="contents"><span>${SECTIONS[0]!.title}</span>${icon("down")}</button>
        <ul id="contents">${SECTIONS.map(({ id, title }) => html`<li><a href="#${id}">${title}</a></li>`)}</ul>
      </nav>
      <div class="sheet">${SECTIONS.map(({ id, title, blocks }) => html`<section id="${id}"><h2>${title}</h2>${blocks.map(toHtml)}</section>`)}</div>
      <div class="leather blue">${stitches(40)}${copyable("main")}<span class="tongue"><i></i></span></div>
    </div>
  </main>
  ${footer}
</div>`;
