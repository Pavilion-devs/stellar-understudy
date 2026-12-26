// Everything the website says, as HTML. The build writes it into index.html and 404.html.
import { starterFiles } from "../../../packages/understudy/src/app/starter.js";
import { html, Html } from "../../../packages/understudy/ui/html.js";
import { icon, LOGO } from "../../../packages/understudy/ui/icons.js";
import { PICTURES, PIECES } from "../../../packages/understudy/ui/pictures.js";
import { cloud, mixed, small, stitches } from "./art.js";
import { CARDS, HABITS, PROJECTS, WALLETS } from "./facts.js";
import type { Version } from "./house.js";

const COMMAND = "npx stellar-understudy";

const copyable = (place: string) =>
  html`<div class="command ${place}"><code>${COMMAND}</code><button class="go" type="button" data-copy="${COMMAND}">${icon("copy")}<span>Copy</span></button></div>`;

const header = html`<header class="top" id="top">
  <a class="brand" href="#top">${LOGO}<span>Understudy</span></a>
  <nav aria-label="Sections">
    <a href="#try">Try it</a><a href="#why">Why</a><a href="#see">What you see</a><a href="#wallets">Wallets</a>
  </nav>
  <a class="go dark" href="#start">Start</a>
</header>`;

const hero = html`<section class="hero">
  <h1>Your app works until the wallet says <button class="no" type="button" data-play="3" aria-describedby="no-does">No</button></h1>
  <span class="unseen" id="no-does">Plays a wallet that refuses, further down</span>
  <div class="pitch">
    <p>Understudy is a pretend Stellar wallet for your tests. It refuses, stalls and switches accounts when you tell it to, so you see what your app does before your users do.</p>
    ${copyable("")}
  </div>
</section>`;

const FIRST = CARDS[2]!;

const guestbook = (version: Version, name: string) => html`<article class="booth" data-version="${version}">
  <div class="window">
    <div class="address"><i></i><i></i><i></i><h3>${name}</h3></div>
    <iframe title="${name} of the guestbook" data-src="/stage.html?${version}" loading="lazy"></iframe>
  </div>
  <div class="verdict" role="status"></div>
</article>`;

const purse = html`<section class="purse" id="try" aria-label="Try it">
  <div class="tickets" role="group" aria-label="What the wallet does">
    ${CARDS.map(
      ({ number, short, art }) => html`<button class="ticket" type="button" data-play="${number}" aria-pressed="${String(number === FIRST.number)}">
        <svg viewBox="0 0 124 64" aria-hidden="true">${art}</svg><span>${short}</span>
      </button>`,
    )}
  </div>
  <div class="leather dark">
    ${stitches(40)}
    <div class="now">
      <div aria-live="polite"><h2 id="title">${FIRST.title}</h2><p id="about">${FIRST.about}</p></div>
    </div>
    <button class="strap" type="button" data-play="again"><i>${icon("play")}</i><span>Play</span></button>
    <div class="booths">${guestbook("careless", "First draft")}${guestbook("careful", "Fixed version")}</div>
    <p class="honest">Both are real apps, running in your browser on Stellar’s test network. Press their buttons yourself if you like. The verdicts come from our graded run on 26 December 2026.</p>
  </div>
</section>`;

const order = mixed(PROJECTS);

const why = html`<section class="why" id="why">
  <h2>74 projects wrote their own pretend wallet. We wrote the 75th so you don’t have to.</h2>
  <div class="asked">
    <p id="counted" aria-live="polite">${HABITS[0]!.says}</p>
    <div class="tabs" role="group" aria-label="What the wallet does">${HABITS.map(
      ({ count, tab }, index) => html`<button type="button" data-count="${count}" aria-pressed="${String(index === 0)}">${tab}</button>`,
    )}</div>
  </div>
  <div class="crowd" aria-hidden="true">
    ${order.map((place, index) => small("theirs", `--place:${place};--wait:${(index % 15) * 12}ms`))}${small("ours", "")}
  </div>
  <p class="source">Each small wallet is a public project on GitHub with its own fake Freighter wallet. We read their code in December 2026. The lime one is Understudy, and it does all of this.</p>
</section>`;

const see = html`<section class="see" id="see">
  <div class="words">
    <h2>It shows what your user saw</h2>
    <p>For every situation you get what the wallet did, what your page said back, a picture of that moment, and what usually puts it right.</p>
  </div>
  <img class="shot wide" src="/pictures/results.webp" width="2000" height="1475" alt="Understudy’s results: the user refused to sign, Freighter told the page, and the page said nothing. What usually helps is shown below it." loading="lazy" />
  <div class="split">
    <div class="words">
      <h2>Or be the wallet yourself</h2>
      <p>Your app opens in its own window and every question it has for the wallet comes to you. Sign, refuse, let it wait, or switch account in the middle.</p>
    </div>
    <img class="shot" src="/pictures/hand.webp" width="1124" height="820" alt="A pretend wallet asks: your app wants a signature. The answers are Refuse and Sign." loading="lazy" />
  </div>
</section>`;

/** Three pictures of a wallet with its own words sticking out of it. */
const voice = (leather: (typeof WALLETS)[number]["leather"], refusal: string): Html => {
  const [first, second] = refusal === "User declined access" ? ["User declined", "access"] : refusal.replace(/ (this|the) request\.$/, "|$1 request.").split("|");
  const line = (y: number, text = "") => PIECES.words(72, y, text, 13.5);
  return PIECES.wallet(leather, [PIECES.slip([48, 8], -3, 144, html`${line(28, `“${first}`)}${line(47, `${second}”`)}`)]);
};

const wallets = html`<section class="wallets" id="wallets">
  <h2>Three wallets, three ways of saying no</h2>
  <ul>${WALLETS.map(
    ({ name, leather, refusal, plays }) => html`<li>${voice(leather, refusal)}<div><h3>${name}</h3><p>${plays}</p></div></li>`,
  )}</ul>
</section>`;

const QUESTIONS = [
  ["Can it touch real money?", "No. It signs for Stellar’s test network and refuses everything else. Its accounts are new and empty, and only ever get free test XLM."],
  ["Does my code leave my computer?", "No. Your code and your results stay with you, and there is no account to make. Only the test transactions go to Stellar’s test network."],
  ["Do I still need the real wallets?", "Yes, once. Understudy copies what they do, so you can try everything often. Before you launch, connect a real one and sign something small."],
  ["What does it cost?", "Nothing. It is open source under the MIT licence. You need Node 22.12 or newer, and it works through Playwright."],
];

const questions = html`<section class="questions" aria-labelledby="good-to-know">
  <h2 id="good-to-know">Good to know</h2>
  <dl>${QUESTIONS.map(([question, answer]) => html`<div><dt>${question}</dt><dd>${answer}</dd></div>`)}</dl>
</section>`;

/** The very test that the app writes for someone who fills in its form like this. */
const [test, settings] = starterFiles({
  app: "Tea shop",
  wallets: ["freighter", "lobstr"],
  connect: "Connect wallet",
  picks: false,
  sign: "Pay",
  success: "Thank you",
  address: "http://localhost:3000",
  start: "npm run dev",
});

const coloured = (code: string) =>
  new Html(html`${code}`.text.replace(/&#34;.*?&#34;/g, "<i>$&</i>").replace(/\/\/ .*/g, "<em>$&</em>"));

const start = html`<section class="start" id="start">
  <div class="words">
    <h2>One command, in your app’s folder</h2>
    <div><p>Understudy opens on your computer and asks which buttons connect and sign.</p>
    <p>From your answers it writes this test into your project, then plays every situation and shows you what broke.</p></div>
  </div>
  <div class="papers">
    <div class="paper below" aria-hidden="true"><h3>${settings!.name}</h3></div>
    <div class="paper above"><h3>${test!.name}</h3><pre tabindex="0"><code>${coloured(test!.text.trimEnd())}</code></pre></div>
  </div>
  <div class="leather blue">${stitches(40)}${copyable("main")}<span class="tongue"><i></i></span></div>
</section>`;

const footer = html`<footer>
  <a class="brand" href="#top">${LOGO}<span>Understudy</span></a>
  <p>An independent open-source project. Stellar, Freighter, Varial, MetaMask and LOBSTR belong to their owners, who didn’t make or approve this.</p>
</footer>`;

export const home = (): Html => html`<div class="sky">
  ${cloud("wide", "one")}${cloud("small", "two")}${cloud("small", "three")}
  ${header}
  <main><svg class="thread" aria-hidden="true"><path/></svg>${hero}${purse}<div class="calm">${why}${see}${wallets}${questions}</div>${cloud("wide", "four")}${cloud("small", "five")}${start}</main>
  ${footer}
</div>
<script id="situations" type="application/json">${new Html(JSON.stringify(CARDS.map(({ number, title, about }) => ({ number, title, about }))))}</script>
<script id="habits" type="application/json">${new Html(JSON.stringify(HABITS.map(({ says }) => says)))}</script>`;

export const lost = (): Html => html`<div class="sky lost">
  ${cloud("wide", "one")}${cloud("small", "two")}
  <main>${PICTURES.quiet()}<h1>This wallet is empty</h1><p>The page you asked for isn’t here.</p><a class="go" href="/">Go to the start</a></main>
</div>`;
