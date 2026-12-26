import { expect, test } from "@playwright/test";
import { understudy } from "stellar-understudy";

test("a user refuses to pay, then changes their mind", async ({ page }) => {
  const wallet = await understudy(page); // before the page opens
  await wallet.fund();
  await page.goto("/");
  await page.getByRole("button", { name: "Connect wallet" }).click();

  wallet.refuse("sign");
  await page.getByRole("button", { name: "Pay" }).click();
  await expect(page.getByText("You declined in your wallet")).toBeVisible();

  wallet.approve("sign");
  await page.getByRole("button", { name: "Pay" }).click();
  await expect(page.getByText("Thank you")).toBeVisible({ timeout: 30_000 }); // a real transaction takes a moment
});
