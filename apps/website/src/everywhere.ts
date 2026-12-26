// What every page of the website does.
export const one = <T extends Element = HTMLElement>(selector: string, inside: ParentNode = document) => inside.querySelector<T>(selector)!;
export const all = <T extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];

/** Whether someone asked their computer for less motion. */
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// --- The header gets a background once the page is on its way ---

const top = one(".top");
const lift = () => top.classList.toggle("down", scrollY > 24);
addEventListener("scroll", lift, { passive: true });
lift();

// --- Copying ---

for (const button of all<HTMLButtonElement>("[data-copy]")) {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy!);
      answer(button, "Copied");
    } catch {
      getSelection()?.selectAllChildren(one("code", button.parentElement!));
      answer(button, "Selected");
    }
  });
}

/** Say on the button itself how it went, and take it back after a moment. */
export function answer(button: HTMLElement, words: string): void {
  const label = one("span", button);
  const before = (label.dataset.before ??= label.textContent);
  label.textContent = words;
  setTimeout(() => (label.textContent = before), 2_000);
}

// --- What comes out of its wallet once someone gets there ---

const atHome = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      atHome.unobserve(target);
      target.classList.remove("tucked");
    }
  },
  { threshold: 0.35 },
);

export function comeOut(selector: string): void {
  if (calm) return;
  for (const place of all(selector)) {
    if (place.getBoundingClientRect().top < innerHeight) continue;
    place.classList.add("tucked");
    atHome.observe(place);
  }
}
