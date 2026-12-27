import { all, answer, comeOut, one } from "../everywhere.js";

comeOut(".scene");

// --- The whole page as Markdown ---

const copyPage = one<HTMLButtonElement>("[data-copy-page]");
copyPage.addEventListener("click", async () => {
  const address = copyPage.dataset.copyPage!;
  const text = fetch(address).then((response) => (response.ok ? response.text() : Promise.reject(new Error(response.statusText))));
  try {
    await copy(text);
    answer(copyPage, "Copied");
  } catch {
    location.assign(address); // then it can be copied from there
  }
});

async function copy(text: Promise<string>): Promise<void> {
  try {
    // Safari only allows this when the clipboard is asked first and the text comes after.
    const later = text.then((words) => new Blob([words], { type: "text/plain" }));
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": later })]);
  } catch {
    await navigator.clipboard.writeText(await text); // the way Firefox likes it
  }
}

// --- The list of contents: where you are, and on a phone something to open ---

const contents = one(".contents");
const opener = one<HTMLButtonElement>("button", contents);
const links = all<HTMLAnchorElement>(".contents a");
const sections = links.map((link) => one(link.hash));
contents.classList.add("folds");

const fold = (open: boolean) => opener.setAttribute("aria-expanded", String(open));
opener.addEventListener("click", () => fold(opener.getAttribute("aria-expanded") !== "true"));
for (const link of links) link.addEventListener("click", () => fold(false));
document.addEventListener("click", ({ target }) => contents.contains(target as Node) || fold(false));
document.addEventListener("keydown", ({ key }) => {
  if (key !== "Escape" || opener.getAttribute("aria-expanded") !== "true") return;
  fold(false);
  opener.focus();
});

function lookAround(): void {
  const atTheEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  const line = innerHeight * 0.36;
  const current = atTheEnd ? sections.length - 1 : Math.max(0, sections.findLastIndex((section) => section.getBoundingClientRect().top < line));
  links.forEach((link, index) => {
    if (index === current) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });
  one("span", opener).textContent = links[current]!.textContent;
}
addEventListener("scroll", lookAround, { passive: true });
lookAround();
