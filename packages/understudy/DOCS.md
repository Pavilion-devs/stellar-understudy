# How to use Understudy

Understudy (`stellar-understudy` on npm) is a pretend Stellar wallet for Playwright tests. It refuses, stalls and switches accounts when you tell it to.

## Start

You need Node 22.12 or newer, and an app that uses Stellar’s test network. In your app’s folder, install Understudy together with Playwright, which opens the browser for it:

```bash
npm install --save-dev stellar-understudy @playwright/test
```

```bash
npx playwright install chromium
```

Then open it:

```bash
npx stellar-understudy
```

1. A page opens in your browser and asks what your buttons say.
2. Press **Save and run**. Understudy writes a test into your project and plays seven situations against your app.
3. Open a result to see what the wallet did, what your page said, and what usually helps.

The same command brings you back later. All your projects and their past runs are there.

## Your test

This is what Understudy writes for a tea shop with a “Connect wallet” button and a “Pay” button. It is yours to change.

`tea-shop.understudy.ts`

```ts
import { rehearse } from "stellar-understudy";

for (const wallet of ["freighter", "lobstr"] as const) {
  rehearse("Tea shop", {
    wallet,
    connect: { button: (page) => page.getByRole("button", { name: "Connect wallet" }) },
    // If a user fills something in first, add `steps` here as well.
    sign: { button: (page) => page.getByRole("button", { name: "Pay" }) },
    success: (page) => page.getByText("Thank you"),
  });
}
```

### When one press isn’t enough

Some apps let the user pick a wallet from a list, or need a form filled in first. Add `steps` and do everything your user does. Keep `button` as well, because Understudy checks that it can be pressed again afterwards.

`tea-shop.understudy.ts`

```ts
import { rehearse } from "stellar-understudy";

rehearse("Tea shop", {
  connect: {
    button: (page) => page.getByRole("button", { name: "Connect wallet" }),
    steps: async (page) => {
      await page.getByRole("button", { name: "Connect wallet" }).click();
      await page.getByRole("button", { name: /Freighter|Varial/ }).click();
    },
  },
  sign: {
    button: (page) => page.getByRole("button", { name: "Pay" }),
    steps: async (page) => {
      await page.getByLabel("Cups").fill("2");
      await page.getByRole("button", { name: "Pay" }).click();
    },
  },
  success: (page) => page.getByText("Thank you"),
});
```

### What you can tell it

- `connect`: How a user connects their wallet.
- `sign`: How a user gets to the point where the wallet asks for a signature.
- `success`: Something that shows only once it worked.
- `wallet`: `freighter`, `lobstr`, `metamask` or `varial`. Without it you get `freighter`.
- `url`: The page to open, when it isn’t the first one.
- `cancel`: The way out while your app waits. Without it, Understudy looks for a button called Cancel, Back, Close or something like it.
- `words`: What counts as an explanation, when your app isn’t in English. For example `words: { refused: /rechaz|cancel/i }`. The others are `wrongNetwork`, `emptyAccount` and `switchedAccount`.

Next to the test you get a small settings file, `understudy.config.ts`. It holds your app’s address and the command that starts it.

## The seven situations

### 1. Everything goes well

The user connects and signs. The transaction should land on Stellar’s test network.

What usually helps: Follow the connect and sign steps by hand first. If they work for you, check that `success` in your test names something the page really shows.

### 2. The user refuses to connect

The app should say so and let the user try again.

What usually helps: Catch the refusal, say that nothing was connected, and leave the connect button ready to press again.

### 3. The user refuses to sign

The app should say so, send nothing, and let the user try again.

What usually helps: Check for the wallet’s error before you use what it gave back. Then say that nothing was signed.

### 4. The wallet is on the wrong network

The app should tell the user about it, and send nothing.

What usually helps: Before you ask for a signature, compare the wallet’s network with yours. Some wallets report a wrong network as a refusal.

### 5. The wallet never answers

The page should keep working and let the user back out.

What usually helps: Add a cancel button while you wait, and ignore a signature that arrives after it was pressed.

### 6. The account is brand new and empty

The app should explain that the account needs XLM first.

What usually helps: Look the account up before you build the transaction. If Stellar doesn’t know it, say that it needs XLM first.

### 7. The user switches account midway

The app should show the new account or ask the user to connect again.

What usually helps: Read the wallet’s address again before each signature, or watch it for changes.

### Three of them in one function

Freighter doesn’t throw when its user refuses. It hands back an `error` and an empty signature, so an app that only uses `try` and `catch` never notices. This function checks for that, for the wrong network and for a switched account:

`sign.ts`

```ts
import { getAddress, getNetworkDetails, signTransaction } from "@stellar/varial-sdk";

export async function sign(xdr: string, networkPassphrase: string, address: string) {
  const network = await getNetworkDetails();
  if (network.networkPassphrase !== networkPassphrase) {
    throw new Error("Your wallet is on another network. Switch it, then try again.");
  }

  const wallet = await getAddress();
  if (wallet.address !== address) {
    throw new Error("You switched account. Connect again to use it.");
  }

  const answer = await signTransaction(xdr, { networkPassphrase, address });
  if (answer.error) throw new Error("You declined in your wallet. Nothing was signed.");
  return answer.signedTxXdr;
}
```

The older `@stellar/freighter-api` has the same three functions.

## What the results mean

- Passed: The user got through it, or was told clearly what happened.
- Please look: Nothing is certainly wrong, but someone should judge it. For example, the page said nothing after the user refused.
- Failed: A user would be stuck, misled or left wondering here.
- Could not run: The test never got that far. Usually a button has another name, and the message lists the buttons it did find.
- Can’t be played: It can’t happen with this wallet, or Stellar’s test network was down.

“Failed” and “Could not run” make the test fail, also in CI. “Please look” doesn’t.

Your last 25 runs are kept in `.understudy` in your project. Git leaves that folder out, and nothing in it is sent anywhere.

## The wallets

Each pretend wallet talks to your page the way the real extension does, so your app and its wallet library stay as they are. That goes for Stellar Wallets Kit too.

| | Freighter | LOBSTR | MetaMask |
| --- | --- | --- | --- |
| Everything goes well | yes | yes | no |
| The user refuses to connect | yes | yes | yes |
| The user refuses to sign | yes | yes | no |
| The wallet is on the wrong network | yes | no | yes |
| The wallet never answers | yes | yes | no |
| The account is brand new and empty | yes | yes | no |
| The user switches account midway | yes | no | no |

- Freighter: It has been called Varial since October 2026. Both names work, and so do both of its libraries.
- LOBSTR: It never tells an app its network, or that its user switched account. Developers report that the real one signs only for the main network. Ours signs for the test network, so you can try your app before it goes live.
- MetaMask: It signs for Stellar’s main network only, and Understudy never signs there. That leaves what happens before a signature.

## Be the wallet yourself

Open **Situations** in Understudy and press **Play it**. Your app opens in a window of its own, and every question it has for the wallet comes to you.

Sign, refuse, or let it wait. You can also switch account or network while your app is in the middle of something. Close the window when you are done.

## Tests of your own

The seven situations are a start. For anything else, put a pretend wallet in any Playwright test and tell it what to do.

`changes-mind.spec.ts`

```ts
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
```

It says yes to everything until you tell it otherwise.

- `wallet.refuse("sign")`: Says no from now on. Use `"connect"` for the other question.
- `wallet.ignore("sign")`: Leaves the question open, like a user who walked away. A later `approve` or `refuse` answers it.
- `wallet.approve("sign")`: Says yes from now on.
- `wallet.fund()`: Gets free test XLM. Until then the account is brand new and empty.
- `wallet.switchAccount()`: Moves to a new account and returns its address. Give it an earlier address to go back.
- `wallet.switchNetwork("mainnet")`: Puts Freighter on the wrong network, and `"testnet"` puts it back. The other two know only one.
- `wallet.forgetSites()`: Makes your app connect again.
- `wallet.address`: The account in use.
- `wallet.waiting`: The questions nobody has answered yet.
- `wallet.calls`: Everything your app asked for, and how each time ended.

`understudy(page, { wallet: "lobstr" })` plays another wallet. To use one account every time, pass the `secret` of a test account.

## Run it in CI

The tests are ordinary Playwright tests, so they run wherever Playwright does. No screen and no real wallet needed.

```bash
npx playwright test --config understudy.config.ts
```

This also writes `understudy-report/index.html`, one file with every result and picture in it, and `report.json` for your own scripts. On GitHub you can keep it with every run:

`.github/workflows/wallets.yml`

```yml
name: Wallets
on: push
jobs:
  understudy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: lts/*
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test --config understudy.config.ts
      - uses: actions/upload-artifact@v7
        if: ${{ !cancelled() }}
        with:
          name: understudy-report
          path: understudy-report
```

When Stellar’s test network is down, the situations are skipped, and your build stays green.

## The command

Run `npx stellar-understudy` in your app’s folder. It takes three options.

- `--port 5000`: Opens it at another address. Without it, that is `localhost:4400`.
- `--no-open`: Leaves your browser alone and only prints the address.
- `--help`: Lists these.

## When it gets stuck

- We could not find the button to connect: The name in your test has to match what the page shows. The message lists the buttons it did find.
- The button to sign stayed greyed out: Your user probably fills something in first. Do that in [`steps`](#your-test).
- The app never asked the wallet to connect: Most apps show a list of wallets first, so pick one in [`steps`](#your-test). Newer lists say Varial where older ones say Freighter.
- The app never told the user it worked: Check that `success` names something the page really shows, and give it words that aren’t there from the start.
- A clear message still gets “Please look” or “Failed”: Your app may use words we don’t know. Add them under [`words`](#your-test).
- Playwright’s browser isn’t installed yet: Run `npx playwright install chromium`.
- Playwright’s browser needs a few things this computer doesn’t have: This happens on Linux. Run `npx playwright install --with-deps chromium`.
- Stellar’s test network isn’t available right now: Your app is fine. The free test network is sometimes busy or being reset, so try again in a few minutes.

## What it can’t do

It doesn’t replace the real wallet. It copies what the wallets do today, and they change. Before you launch, connect a real one and sign something small.

It never signs for the main network. If your app only knows that one, give it a setting for the test network.

It plays browser extensions. Phone wallets, hardware wallets and passkeys are out of reach for now. We test it in Chromium only.
