# Understudy

A pretend Stellar wallet for Playwright tests. It refuses, stays silent, sits on the wrong network or switches account when you tell it to. Then it shows you how your app coped.

It plays Freighter (now called Varial), LOBSTR and MetaMask on Stellar’s test network. Your app and its wallet library stay as they are.

## Start

You need Node.js 22.12 or newer. In your app’s folder:

```bash
npm install --save-dev stellar-understudy @playwright/test
npx playwright install chromium
npx stellar-understudy
```

A page opens and asks what your buttons say. It writes a test, plays seven situations against your app, and shows what your user saw each time. Nothing leaves your computer.

## The test

```ts
import { rehearse } from "stellar-understudy";

rehearse("Tea shop", {
  wallet: "freighter",
  connect: { button: (page) => page.getByRole("button", { name: "Connect wallet" }) },
  sign: { button: (page) => page.getByRole("button", { name: "Pay" }) },
  success: (page) => page.getByText("Thank you"),
});
```

That plays a user for whom everything goes well, one who refuses to connect, one who refuses to sign, a wallet on the wrong network, a wallet that never answers, an empty account, and a user who switches account midway.

You can also steer the wallet yourself in any Playwright test:

```ts
import { expect, test } from "@playwright/test";
import { understudy } from "stellar-understudy";

test("a user refuses to pay", async ({ page }) => {
  const wallet = await understudy(page); // before the page opens
  await wallet.fund();
  await page.goto("/");
  await page.getByRole("button", { name: "Connect wallet" }).click();

  wallet.refuse("sign");
  await page.getByRole("button", { name: "Pay" }).click();
  await expect(page.getByText("You declined in your wallet")).toBeVisible();
});
```

Everything else is in `DOCS.md`, next to this file. If a coding agent does the work, point it there.

It never signs for the main network, and it doesn’t replace a last check with a real wallet.

[Website](https://stellar-understudy.vercel.app). [Source code and demo](https://github.com/Pavilion-devs/stellar-understudy). MIT licence.
