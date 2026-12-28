// What the pages of the website share: the header, the footer, the command and the example.
import { starterFiles } from "../../../packages/understudy/src/app/starter.js";
import { html, Html } from "../../../packages/understudy/ui/html.js";
import { icon, LOGO } from "../../../packages/understudy/ui/icons.js";

export const COMMAND = "npx stellar-understudy";
const GITHUB = "https://github.com/Pavilion-devs/stellar-understudy";

export const copyable = (place: string) =>
  html`<div class="command ${place}"><code>${COMMAND}</code><button class="go" type="button" data-copy="${COMMAND}">${icon("copy")}<span>Copy</span></button></div>`;

const PLACES = [["Try it", "try"], ["Why", "why"], ["What you see", "see"], ["Wallets", "wallets"]];

export const header = (page: "home" | "docs") => html`<header class="top" id="top">
  <a class="brand" href="${page === "home" ? "#top" : "/"}">${LOGO}<span>Understudy</span></a>
  <nav aria-label="Website">
    ${PLACES.map(([name, id]) => html`<a href="${page === "home" ? "" : "/"}#${id}">${name}</a>`)}<a class="always" href="/docs/" ${page === "docs" && html`aria-current="page"`}>Docs</a>
    <a href="${GITHUB}">GitHub</a>
  </nav>
  <a class="go dark" href="#start">Start</a>
</header>`;

export const footer = html`<footer>
  <a class="brand" href="#top">${LOGO}<span>Understudy</span></a>
  <a class="code" href="${GITHUB}">Code on GitHub</a>
  <p>An independent open-source project. Stellar, Freighter, Varial, MetaMask and LOBSTR belong to their owners, who didn’t make or approve this.</p>
</footer>`;

/** The very files that the app writes for someone who fills in its form like this. */
export const TEA_SHOP = starterFiles({
  app: "Tea shop",
  wallets: ["freighter", "lobstr"],
  connect: "Connect wallet",
  picks: false,
  sign: "Pay",
  success: "Thank you",
  address: "http://localhost:3000",
  start: "npm run dev",
});

/** Strings in blue and remarks in grey. More colours than that only make code harder to read. */
export const coloured = (code: string) =>
  new Html(html`${code}`.text.replace(/&#34;.*?&#34;/g, "<i>$&</i>").replace(/(?<!:)\/\/ .*/g, "<em>$&</em>"));
