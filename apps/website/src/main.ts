import { html, type Html } from "../../../packages/understudy/ui/html.js";
import { chip } from "../../../packages/understudy/ui/parts.js";
import type { Step, Version } from "./house.js";
import verdicts from "./verdicts.json";

const one = <T extends Element = HTMLElement>(selector: string, inside: ParentNode = document) => inside.querySelector<T>(selector)!;
const all = <T extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];

// --- The two guestbooks ---

const VERSIONS: Version[] = ["careless", "careful"];
const NO_NETWORK_NEEDED = "Stellar’s test network isn’t answering right now. “Won’t connect” works without it.";

const SAYS: Record<Exclude<Step, "done" | "closed">, string> = {
  funding: "Getting free test XLM for a new account",
  connect: "Connecting the wallet",
  write: "Writing a message",
  sign: "Asking the wallet to sign",
  answer: "Now the wallet does its thing",
  watch: "Watching what the page does",
};

const situations: { number: number; title: string; about: string }[] = JSON.parse(one("#situations").textContent);
const again = one(".strap span");
let chosen = 3;
let begun = false;

const booth = (version: Version) => one(`.booth[data-version=${version}]`);
const report = (version: Version, words: Html) => (one(".verdict", booth(version)).innerHTML = words.text);

function verdict(version: Version): Html {
  const { status, reasons } = (verdicts[version] as Record<string, { status: string; reasons: string[] }>)[chosen]!;
  return html`${chip(status === "pass" ? "pass" : "fail")}<p>${reasons.join(" ")}</p>`;
}

/** Free test XLM for each account, asked for once. */
const funded = new Map<string, Promise<boolean>>();

async function askForXlm(address: string): Promise<boolean> {
  const there = async () => (await fetch(`https://horizon-testnet.stellar.org/accounts/${address}`)).ok;
  for (const wait of [0, 1_500, 4_000]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      const answer = await fetch(`https://friendbot.stellar.org/?addr=${address}`, { signal: AbortSignal.timeout(20_000) });
      if (answer.ok || (await there())) return true;
    } catch {
      // Ask again, the test network is often busy.
    }
  }
  return false;
}

window.house = {
  tell(version, step) {
    if (step === "done") report(version, verdict(version));
    else if (step === "closed") report(version, html`${chip("skipped", "Can’t be played now")}<p>${NO_NETWORK_NEEDED}</p>`);
    else report(version, html`${chip("playing")}<p>${SAYS[step]}</p>`);
  },
  fund(address) {
    const asked = funded.get(address) ?? askForXlm(address);
    funded.set(address, asked);
    asked.then((worked) => worked || funded.delete(address)); // next time, ask again
    return asked;
  },
};

/** Every play starts with a fresh page. `replace` keeps it out of the visitor's history. */
function load(version: Version, play?: number): void {
  const frame = one<HTMLIFrameElement>("iframe", booth(version));
  const address = `${frame.dataset.src}${play ? `&play=${play}` : ""}`;
  frame.contentWindow!.location.replace(address);
}

function play(number: number): void {
  begun = true;
  chosen = number;
  const { title, about } = situations.find((each) => each.number === number)!;
  one("#title").textContent = title;
  one("#about").textContent = about;
  for (const ticket of all<HTMLButtonElement>(".ticket")) {
    const picked = Number(ticket.dataset.play) === number;
    ticket.setAttribute("aria-pressed", String(picked));
    if (picked) keepInView(ticket);
  }
  for (const version of VERSIONS) {
    report(version, html`${chip("playing")}<p>Opening the guestbook</p>`);
    load(version, number);
  }
  again.textContent = "Play again";
}

/** On a phone the cards scroll sideways. This moves only them, never the page. */
function keepInView(ticket: HTMLElement, behavior: ScrollBehavior = "smooth"): void {
  const row = ticket.parentElement!;
  row.scrollTo({ left: ticket.offsetLeft - (row.clientWidth - ticket.offsetWidth) / 2, behavior });
}
keepInView(one(".ticket[aria-pressed=true]"), "instant");

for (const button of all<HTMLButtonElement>("[data-play]")) {
  button.addEventListener("click", () => {
    play(button.dataset.play === "again" ? chosen : Number(button.dataset.play));
    if (!button.closest(".leather")) one("#try").scrollIntoView();
  });
}

// Open both guestbooks once the page itself is there, so that they are ready when someone looks.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const open = () => {
  if (!begun) for (const version of VERSIONS) load(version);
};
if (document.readyState === "complete") open();
else window.addEventListener("load", open, { once: true });

// The first situation plays by itself as soon as both guestbooks are in view.
const watcher = new IntersectionObserver(
  ([entry]) => {
    if (!entry!.isIntersecting) return;
    watcher.disconnect();
    if (!begun) play(chosen);
  },
  { threshold: 0.4 },
);
if (!calm) watcher.observe(one(".booths"));

// --- The 75 small wallets ---

function light(count: number): void {
  for (const wallet of all<SVGElement>(".small-wallet.theirs")) {
    wallet.classList.toggle("shut", Number(wallet.style.getPropertyValue("--place")) >= count);
  }
}

const habits = all<HTMLButtonElement>("[data-count]");
const says = JSON.parse(one("#habits").textContent) as string[];
habits.forEach((tab, index) =>
  tab.addEventListener("click", () => {
    for (const each of habits) each.setAttribute("aria-pressed", String(each === tab));
    one("#counted").textContent = says[index]!;
    light(Number(tab.dataset.count));
  }),
);
light(Number(habits[0]!.dataset.count));

// --- Copying the command ---

for (const button of all<HTMLButtonElement>("[data-copy]")) {
  const label = one("span", button);
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy!);
      label.textContent = "Copied";
    } catch {
      getSelection()?.selectAllChildren(one("code", button.parentElement!));
      label.textContent = "Selected";
    }
    setTimeout(() => (label.textContent = "Copy"), 2_000);
  });
}

// --- The thread from “No” to its card ---

const pathOfThread = one<SVGPathElement>(".thread path");

function sew(): void {
  const origin = one("main").getBoundingClientRect();
  const no = one(".no").getBoundingClientRect();
  const row = one(".tickets").getBoundingClientRect();
  const card = one(".ticket[data-play='3']").getBoundingClientRect();
  const from = { x: no.right - no.height * 0.4 - origin.x, y: no.bottom - 14 - origin.y };
  const to = { x: card.left + card.width * 0.62 - origin.x, y: row.top + 4 - origin.y };
  const fits = to.x > from.x + 20 && to.y > from.y + 20;
  const swing = (to.y - from.y) * 0.9;
  pathOfThread.setAttribute("d", fits ? `M${from.x} ${from.y}C${from.x + 10} ${from.y + swing} ${to.x} ${from.y - swing * 0.3} ${to.x} ${to.y}` : "");
}
document.fonts.ready.then(sew);
addEventListener("resize", sew);

// --- The header ---

const top = one(".top");
const links = all<HTMLAnchorElement>(".top nav a");
const places = links.map((link) => one(link.hash));

function lookAround(): void {
  top.classList.toggle("down", scrollY > 24);
  const line = innerHeight * 0.42;
  const current = places.findLastIndex((place) => place.getBoundingClientRect().top < line);
  const past = one("#start").getBoundingClientRect().top < line;
  links.forEach((link, index) => {
    if (index === current && !past && scrollY > 24) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });
}
addEventListener("scroll", lookAround, { passive: true });
lookAround();
