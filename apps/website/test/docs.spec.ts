import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { SITUATIONS } from "../../../packages/understudy/src/rehearsal/situations.js";

test("the header leads from the start page to the docs and back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Docs" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "How to use Understudy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Docs" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Wallets", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Three wallets, three ways of saying no" })).toBeInViewport();
});

test("the contents lead to every part, and show where you are", async ({ page }) => {
  await page.goto("/docs/");
  const links = page.getByRole("navigation", { name: "On this page" }).getByRole("link");
  for (const link of await links.all()) {
    await link.click();
    await expect(page.getByRole("heading", { level: 2, name: (await link.textContent())!, exact: true })).toBeInViewport();
    await expect(link).toHaveAttribute("aria-current", "true");
  }
});

test("on a phone the contents fold away", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/docs/");
  const contents = page.getByRole("navigation", { name: "On this page" });
  await expect(contents.getByRole("link")).toHaveCount(0);
  await contents.getByRole("button").click();
  await contents.getByRole("link", { name: "Run it in CI" }).click();
  await expect(contents.getByRole("link")).toHaveCount(0);
  await expect(contents.getByRole("button")).toHaveText("Run it in CI");
  await expect(page.getByRole("heading", { name: "Run it in CI" })).toBeInViewport();
});

test("every link within the docs has somewhere to go", async ({ page }) => {
  await page.goto("/docs/");
  const lost = await page.locator("a[href^='#']").evaluateAll((links) => links.map((link) => link.getAttribute("href")!).filter((place) => !document.querySelector(place)));
  expect(lost).toEqual([]);
});

test("copies the whole page as Markdown", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/docs/");
  await page.getByRole("button", { name: "Copy for your agent" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  for (const title of await page.getByRole("heading", { level: 2 }).allTextContents()) expect(copied).toContain(`## ${title}\n`);
  for (const { title, helps } of SITUATIONS) expect(copied).toMatch(new RegExp(`${title}[^#]+${helps.slice(0, 20)}`));
});

test("the copy inside the package says the same", async ({ request }) => {
  const copy = readFileSync(new URL("../../../packages/understudy/DOCS.md", import.meta.url), "utf8");
  expect(copy, "Run `npm run docs` to write it again.").toBe(await (await request.get("/docs.md")).text());
});
