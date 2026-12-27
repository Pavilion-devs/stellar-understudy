import type { Page } from "@playwright/test";

/** Chromium without a window is the only one that doesn't let a button copy unless it is told to. */
export async function allowCopying(page: Page): Promise<void> {
  if (page.context().browser()?.browserType().name() === "chromium") await page.context().grantPermissions(["clipboard-write"]);
}

/** What a user gets when they paste. Unlike asking for the clipboard, this works in every browser. */
export async function paste(page: Page): Promise<string> {
  await page.evaluate(() => document.body.append(Object.assign(document.createElement("textarea"), { id: "pasted" })));
  await page.locator("#pasted").focus();
  await page.keyboard.press("ControlOrMeta+V");
  return page.locator("#pasted").inputValue();
}
