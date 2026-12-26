// The guestbook as it runs on the website: in a frame, with our pretend wallet in the page
// instead of in a test. This plays the user: it moves the pointer, types and presses.
import "./buffer.js";
import { Keypair } from "@stellar/stellar-sdk";
import { StandIn } from "../../../packages/understudy/src/stand-in.js";
import { freighter } from "../../../packages/understudy/src/wallets/freighter.js";
import type { Step, Version } from "./house.js";
import "./stage.css";

const BRIDGE = "understudyBridge";
const LONGEST = 45_000; // a transaction usually lands within ten seconds
const EMPTY_ACCOUNT = 6;

const wanted = new URLSearchParams(location.search);
const version: Version = wanted.has("careless") ? "careless" : "careful";
const number = Number(wanted.get("play"));
const house = window.parent.house;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const pointer = find("#pointer");

const wallet = new StandIn(number === EMPTY_ACCOUNT ? {} : { secret: secretOf(version) });
const voice = freighter.speakFor(wallet);
Object.assign(window, { [BRIDGE]: (request: unknown) => voice.answer(request, location.origin) });
freighter.page(BRIDGE);

// The first draft doesn't handle its errors. That is the point, so keep them out of the console.
let broke = false;
window.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  broke = true;
});

await (version === "careless" ? import("../../guestbook/src/careless.js") : import("../../guestbook/src/careful.js"));

if (number) await play();
else await house?.fund(wallet.address); // so that the first situation can start at once

/** One test account for each version, kept until the visitor closes the page. */
function secretOf(version: Version): string {
  const kept = sessionStorage.getItem(`understudy-${version}`);
  if (kept) return kept;
  const fresh = Keypair.random().secret();
  sessionStorage.setItem(`understudy-${version}`, fresh);
  return fresh;
}

async function play(): Promise<void> {
  const acts: Record<number, () => Promise<void>> = {
    1: async () => {
      await connect();
      await askToSign();
      await until(LONGEST, () => broke || status().includes("Signed."));
    },
    2: async () => {
      await connect("refuse");
    },
    3: async () => {
      wallet.ignore("sign");
      await connect();
      await askToSign();
      await until(LONGEST, () => wallet.waiting.length > 0);
      await answer(() => wallet.refuse("sign"));
    },
    4: async () => {
      wallet.switchNetwork("mainnet");
      await connect();
      await askToSign();
      await until(LONGEST, () => broke || status().includes("network"));
    },
    5: async () => {
      wallet.ignore("sign");
      await connect();
      await askToSign();
      await until(LONGEST, () => wallet.waiting.length > 0);
      tell("answer");
      await pause(2_600);
      const wayOut = find("#cancel");
      await press(wayOut.hidden ? "#sign [type=submit]" : "#cancel");
    },
    6: async () => {
      await connect();
      await askToSign();
      await until(8_000, () => broke || status().includes("XLM"));
    },
    7: async () => {
      await connect();
      await answer(() => wallet.switchAccount());
      if (version === "careful") await until(8_000, () => status().includes("switched"));
      else {
        // The wallet signs with the new account, so Stellar turns the old account's transaction down.
        await askToSign();
        await until(LONGEST, () => broke || status().includes("Signed."));
      }
    },
  };

  const needsFunds = number !== 2 && number !== EMPTY_ACCOUNT;
  if (needsFunds) {
    tell("funding");
    if (!(await house?.fund(wallet.address))) return tell("closed");
  }
  await acts[number]?.();
  tell("watch");
  await pause(1_400);
  pointer.classList.remove("here");
  tell("done");
}

// --- What the user does ---

async function connect(decision: "approve" | "refuse" = "approve"): Promise<void> {
  tell("connect");
  wallet.ignore("connect");
  await press("#connect [value=freighter]");
  await until(5_000, () => wallet.waiting.length > 0);
  if (decision === "refuse") return answer(() => wallet.refuse("connect"));
  await pause(300);
  wallet.approve("connect");
  await pause(500);
}

async function askToSign(): Promise<void> {
  tell("write");
  const field = find<HTMLInputElement>("#message");
  await moveTo(field);
  for (const letter of "Hello, Stellar") {
    field.value += letter;
    await pause(calm ? 0 : 28);
  }
  tell("sign");
  await press("#sign [type=submit]");
}

/** The moment the wallet does its thing. Give people time to see it. */
async function answer(decide: () => void): Promise<void> {
  tell("answer");
  await pause(700);
  decide();
}

async function press(selector: string): Promise<void> {
  const button = find<HTMLButtonElement>(selector);
  await moveTo(button);
  pointer.classList.add("down");
  await pause(140);
  pointer.classList.remove("down");
  button.click();
}

async function moveTo(target: HTMLElement): Promise<void> {
  const box = target.getBoundingClientRect();
  pointer.classList.add("here");
  pointer.style.translate = `${box.left + Math.min(box.width * 0.62, 150)}px ${box.top + box.height * 0.55}px`;
  await pause(calm ? 60 : 480);
}

// --- Small helpers ---

function find<T extends HTMLElement = HTMLElement>(selector: string): T {
  return document.querySelector<T>(selector)!;
}

function status(): string {
  return find("#status").textContent;
}

function tell(step: Step): void {
  house?.tell(version, step);
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function until(ms: number, isTrue: () => boolean): Promise<void> {
  const end = performance.now() + ms;
  while (!isTrue() && performance.now() < end) await pause(80);
}
