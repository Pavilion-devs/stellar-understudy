# Understudy

A pretend Stellar wallet for your tests. It refuses, stays silent, sits on the wrong network or switches account when you tell it to. Then it shows you how your app coped.

![The same guestbook twice, while the wallet’s user refuses to sign. The first draft gets stuck on “Check your wallet to sign”. The fixed version says “You declined in your wallet, so nothing was signed. You can try again.”](.github/pictures/refuses.webp)

Most apps are only tried with a wallet that says yes. Real people say no, walk away, or arrive with an empty account. Understudy plays those people in a real browser, against your real app, on Stellar’s test network.

## How to run it

You need [Node.js](https://nodejs.org) 22.12 or newer. You don’t need a wallet, an account or a key.

```bash
git clone https://github.com/Pavilion-devs/stellar-understudy.git
cd stellar-understudy
npm run demo
```

The first time, this downloads about 350 MB: the packages, and a browser of its own. After that it takes about a minute. On Linux, that browser may need a few system libraries, and then the demo tells you how to add them.

1. It plays seven situations, with three wallets, against two versions of a small guestbook. The careless version only works when nothing goes wrong. The careful one copes with everything.
2. It checks every result against what it should be, and tells you in the terminal whether they all match.
3. It opens the results in your browser, at `http://localhost:4400`. Press Ctrl+C in the terminal when you are done.

![The results page. On the left the problems to fix, in the middle what the user did, what Freighter told the page and what usually helps, and on the right what the user saw.](apps/website/public/pictures/results.webp)

To press the buttons yourself, open **[stellar-understudy.vercel.app](https://stellar-understudy.vercel.app)**. The website plays the same situations on the page, and [the docs](https://stellar-understudy.vercel.app/docs/) are there too. To run it from this repository, use `npm run website`.

## Use it on your own app

In your app’s folder:

```bash
npm install --save-dev stellar-understudy @playwright/test
npx playwright install chromium
npx stellar-understudy
```

A page opens and asks what your buttons say. It writes a test like this one and runs it:

```ts
import { rehearse } from "stellar-understudy";

rehearse("Tea shop", {
  wallet: "freighter",
  connect: { button: (page) => page.getByRole("button", { name: "Connect wallet" }) },
  sign: { button: (page) => page.getByRole("button", { name: "Pay" }) },
  success: (page) => page.getByText("Thank you"),
});
```

It is an ordinary [Playwright](https://playwright.dev) test, so it also runs in CI. Your code and your results stay on your computer. Everything else is in **[the docs](packages/understudy/DOCS.md)**.

> [!NOTE]
> Version 0.1.0 isn’t on npm yet. Until it is, run `npm pack --workspace stellar-understudy` in this repository after the demo, and install the `.tgz` file it makes.

## The seven situations

| | What happens | Your app passes if | Freighter | LOBSTR | MetaMask |
| --- | --- | --- | --- | --- | --- |
| 1 | Everything goes well | the transaction lands on the test network | yes | yes | |
| 2 | The user refuses to connect | it says so, and they can try again | yes | yes | yes |
| 3 | The user refuses to sign | it says so, sends nothing, and they can try again | yes | yes | |
| 4 | The wallet is on the wrong network | it tells them, and sends nothing | yes | | yes |
| 5 | The wallet never answers | the page still works, and they can back out | yes | yes | |
| 6 | The account is brand new and empty | it explains that the account needs XLM | yes | yes | |
| 7 | The user switches account midway | it shows the new account, or asks them to connect again | yes | | |

The gaps are situations that can’t happen with that wallet. LOBSTR never tells an app its network or that its user switched account. MetaMask signs for Stellar’s main network only, and Understudy never signs there.

Freighter has been called Varial since October 2026. Both names work.

## What is real, and what is pretend

- **Only the wallet is pretend.** Your app, its wallet library, the browser, the test network and the transactions are all real.
- **It speaks each wallet’s own language.** It answers the same messages as the browser extension, so your app’s wallet library doesn’t notice. We test it against each maker’s official library.
- **It copies what we could check.** We read the source code of Freighter and MetaMask, and the libraries all three makers publish. LOBSTR’s extension is closed, and developers report that the real one signs for the main network only. Ours signs for the test network, so that you can try your app before it goes live.
- **It isn’t a replacement for the real thing.** Wallets change. Before you launch, connect a real one and sign something small.
- **It never signs for the main network.** Its keys are made fresh for each test, hold only free test money, and never reach the web page.

## On Stellar’s test network

The guestbook is a small contract, written in Rust, that anyone can sign.

| What | On the explorer |
| --- | --- |
| Contract | [`CAW6ZZC5HC3NFERJLEP73AXF3NECTYD5SQTYEV6B2QN3WJVCD54DGX2T`](https://stellar.expert/explorer/testnet/contract/CAW6ZZC5HC3NFERJLEP73AXF3NECTYD5SQTYEV6B2QN3WJVCD54DGX2T) |
| Put there by | [`5e83060c…`](https://stellar.expert/explorer/testnet/tx/5e83060c42a5992450ed24e3ca5a579b7ab426d3c784e28b38a06ec43598a86b) |
| Signed by the pretend Freighter | [`1ec1a2e6…`](https://stellar.expert/explorer/testnet/tx/1ec1a2e679f4421a4f0298d705ad70d0071108450254ab16e10cadf6f62918b4) |
| Signed by the pretend LOBSTR | [`475f0d4e…`](https://stellar.expert/explorer/testnet/tx/475f0d4e640a1538a21c02d95549f5ba357b7487c69f8ced8f33aaadd2c6c8c6) |

Each `npm run demo` adds four more, and the results link to them.

## Why it exists

In December 2026 we found 74 public projects on GitHub that had each written their own fake Freighter for their tests. Going by their code, 39 of them can refuse the way the real wallet does. Four mention the wrong network, two a switched account, and one an empty account.

We then played three open-source Stellar apps that other people made. All three work when nothing goes wrong, and each failed at least two situations. We repeated every problem by hand. We don’t name the apps here, because their makers should hear it first.

Two other tools are worth knowing:

- [`@wallets-e2e/freighter`](https://www.npmjs.com/package/@wallets-e2e/freighter) drives the real Freighter extension, and can press Confirm or Cancel in it. Use it to check your app with the real wallet.
- [`stellar_wallet_mock`](https://github.com/SentinelFi/stellar_wallet_mock) gives a test a Freighter that always says yes.

Understudy adds the misbehaving, covers more than one Stellar wallet, and judges how your app copes.

## How it works

Before your page loads, Playwright puts a small script in it that takes the place of the extension. It passes every question to the test, where the pretend user decides. Signing happens there too.

- [`stand-in.ts`](packages/understudy/src/stand-in.ts) is what all wallets share: the accounts, the network, and a user who says yes, no or nothing.
- [`wallets/`](packages/understudy/src/wallets) has one file per wallet, with its messages and its rules.
- [`rehearsal/`](packages/understudy/src/rehearsal) plays the situations, watches the page and grades it. It only fails what it can be sure of, such as a dead button or a crash. When the wording is the question, it says “Please look” and shows you a picture.
- [`app/`](packages/understudy/src/app) and [`ui/`](packages/understudy/ui) are the page with the results.
- [`apps/guestbook`](apps/guestbook) is the demo. Compare [`careless.ts`](apps/guestbook/src/careless.ts) with [`careful.ts`](apps/guestbook/src/careful.ts) to see what coping takes, and read [its test](apps/guestbook/test/guestbook.spec.ts) for a complete example.
- [`apps/website`](apps/website) is the website with the docs, and [`contracts/guestbook`](contracts/guestbook) is the contract.

To change something here, read [AGENTS.md](AGENTS.md). It is short, and it is for people too.

## Licence

[MIT](LICENSE). The fonts have [their own open licence](https://openfontlicense.org).

Freighter, Varial, LOBSTR and MetaMask belong to their makers, who have nothing to do with this project.
