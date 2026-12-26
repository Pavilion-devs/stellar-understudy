import { expect, test, type Page } from "@playwright/test";
import { HABITS } from "../src/facts.js";

/** What each guestbook should end up telling its user. The first draft mostly gets stuck. */
const STUCK = "Check your wallet to sign.";
const SITUATIONS: [card: string, careless: string, careful: string][] = [
  ["All goes well", "Signed. See the transaction", "Signed. See the transaction"],
  ["Won’t connect", "", "Your wallet was not connected."],
  ["Won’t sign", STUCK, "You declined in your wallet"],
  ["Wrong network", STUCK, "your wallet is on another one"],
  ["Never answers", STUCK, "Cancelled. Nothing was signed."],
  ["Empty account", STUCK, "has no XLM yet"],
  ["Switches account", STUCK, "You switched to another account."],
];

/** The cards of the big wallet. Other parts of the page use some of the same words. */
const cardOf = (page: Page, name: string) => page.locator("#try").getByRole("button", { name });
const booth = (page: Page, version: string) => page.locator(`[data-version=${version}]`);
const said = (page: Page, version: string) => booth(page, version).frameLocator("iframe").locator("#status");

for (const [index, [card, careless, careful]] of SITUATIONS.entries()) {
  test(`the card “${card}” plays on both guestbooks`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    await page.goto("/");
    await cardOf(page, card).click();
    await expect(cardOf(page, card)).toHaveAttribute("aria-pressed", "true");

    for (const [version, words, verdict] of [
      ["careless", careless, index === 0 ? "Passed" : "Failed"],
      ["careful", careful, "Passed"],
    ] as const) {
      await expect(booth(page, version).getByRole("status").first()).toContainText(verdict, { timeout: 75_000 });
      if (words) await expect(said(page, version)).toContainText(words);
      else await expect(said(page, version)).toBeEmpty();
    }
    expect(problems).toEqual([]);
  });
}

test("“No” in the headline plays a wallet that refuses", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // nothing starts by itself
  await page.goto("/");
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(page.getByRole("heading", { name: "The user refuses to sign" })).toBeInViewport();
  await expect(booth(page, "careful").getByRole("status").first()).toContainText("Passed", { timeout: 60_000 });
});

test("says so when Stellar’s test network is down", async ({ page }) => {
  await page.route(/stellar\.org/, (route) => route.abort());
  await page.goto("/");
  await cardOf(page, "Won’t sign").click();
  await expect(booth(page, "careful").getByRole("status").first()).toContainText("isn’t answering right now", { timeout: 30_000 });
  await cardOf(page, "Won’t connect").click();
  await expect(said(page, "careful")).toContainText("Your wallet was not connected.");
});

test("lights as many small wallets as the sentence says", async ({ page }) => {
  await page.goto("/");
  for (const { tab, count, says } of HABITS) {
    await page.locator("#why").getByRole("button", { name: tab }).click();
    await expect(page.locator("#counted")).toHaveText(says);
    await expect(page.locator(".small-wallet.theirs:not(.shut)")).toHaveCount(count);
  }
  await expect(page.locator(".small-wallet")).toHaveCount(75);
});

test("copies the command", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Copy" }).first().click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("npx stellar-understudy");
});

for (const width of [360, 390, 820, 1100, 1440, 1920]) {
  test(`fits a window ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const small = await page.locator("a, button").evaluateAll((all) =>
      all.filter((each) => each.checkVisibility()).map((each) => ({ name: each.textContent.trim(), box: each.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 44 || box.height < 44).map(({ name, box }) => `${name}: ${box.width} by ${box.height}`),
    );
    expect(small).toEqual([]);
  });
}
