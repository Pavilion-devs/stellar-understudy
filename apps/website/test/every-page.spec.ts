import { expect, test } from "@playwright/test";

for (const address of ["/", "/docs/"]) {
  for (const width of [320, 343, 360, 390, 820, 920, 1100, 1440, 1920]) {
    test(`${address} fits a window ${width} pixels wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(address);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // Nothing may stick out of the header or a command, and everything has to be big enough for a finger.
      expect(await page.locator(".top, .command").evaluateAll((all) => all.filter((each) => each.scrollWidth > each.clientWidth).map((each) => each.className))).toEqual([]);
      const small = await page.locator("button, a:not(p a, dd a, li span a)").evaluateAll((all) =>
        all.filter((each) => each.checkVisibility()).map((each) => ({ name: each.textContent.trim(), box: each.getBoundingClientRect() }))
          .filter(({ box }) => box.width < 44 || box.height < 44).map(({ name, box }) => `${name}: ${box.width} by ${box.height}`),
      );
      expect(small).toEqual([]);
    });
  }

  test(`${address} keeps still for people who want less motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(address);
    const moving = await page.evaluate(() => document.getAnimations().filter((each) => Number(each.effect?.getComputedTiming().duration) > 1).length);
    expect(moving).toBe(0);
    await expect(page.locator(".tucked")).toHaveCount(0);
  });
}
