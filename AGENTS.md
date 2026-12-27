# Working on Understudy

These notes are for coding agents and people who change this repository.

**Testing your own app with Understudy?** Read [packages/understudy/DOCS.md](packages/understudy/DOCS.md) instead. An installed copy is at `node_modules/stellar-understudy/DOCS.md`. For most apps, one `rehearse(...)` call per wallet is the whole job. When a situation fails, fix the app. Don’t loosen the test.

## Commands

Run them from the top folder. `npm run demo` also installs everything the first time.

| Command | What it does |
| --- | --- |
| `npm run demo` | Plays both guestbooks, checks all 42 results, opens them. With `CI=1` it stops after the check. |
| `npm test` | Builds the package and tests it. It takes a minute or two and needs the internet. |
| `npm run test:website` | Builds the website and tests it. |
| `npm run test:contract` | Tests the contract. Needs [Rust](https://rustup.rs). |
| `npm run website` | Serves the website and the docs while you change them. |
| `npm run docs` | Writes `packages/understudy/DOCS.md` again from the website’s words. |

`npm run build` builds the package, and the rest of the repository uses what it makes. After that, you can run one test file with `npx playwright test grading` in `packages/understudy`, and check the types of the website or the guestbook with `npm run build --workspace website` or `--workspace guestbook`.

## Where things are

- `packages/understudy/src/stand-in.ts`: what every pretend wallet shares. Accounts, network, and a user who approves, refuses or ignores.
- `packages/understudy/src/wallets/`: one file per wallet. The comment at the top says what was copied, from where, and what is unconfirmed.
- `packages/understudy/src/rehearsal/`: `situations.ts` plays the seven situations, `stage.ts` works the page, `watch.ts` reads what it says.
- `packages/understudy/src/report/`: turns a Playwright run into results.
- `packages/understudy/src/app/` and `ui/`: the command and its page. `dist/` is built from them, so never edit it.
- `apps/guestbook/`: the demo. `careless.ts` is wrong on purpose, so don’t fix it.
- `apps/website/`: the website. The docs are written in `src/docs/sections.ts`.
- `contracts/guestbook/`: the contract. `deployments/testnet.json` says where it lives.

## Rules

1. **Never sign for the main network,** and never add a way to switch that off.
2. **Secret keys stay out of the page, the logs, the results and this repository.** Make fresh test accounts.
3. **Copy wallets, don’t imagine them.** Every behaviour needs a source: the wallet’s code, its official library or its documentation. Write down what you couldn’t confirm.
4. **Test a wallet through its maker’s own library,** the way an app uses it.
5. **Only fail what is certain.** A dead button, a crash and a lost transaction are certain. Whether a sentence is clear is not, so that is “Please look”.
6. **Never blame the app for our own mistake.** A wrong button name in the test is “Could not run”.
7. **Write for someone who is new to this.** Short sentences and everyday words, in the page, the docs and the errors.

## Adding a wallet

In `packages/understudy`:

1. Write `src/wallets/<name>.ts` as a `WalletAdapter`. [`adapter.ts`](packages/understudy/src/wallets/adapter.ts) explains each part. `lobstr.ts` is the shortest example.
2. Add it to `WALLETS` and `WalletName` in `src/understudy.ts`, to `NAMES` in `src/app/starter.ts`, and to `WALLETS` in `ui/pages/setup.ts`.
3. List the situations that can’t happen with it in `notPlayed`, each with a reason.
4. Test it through the maker’s library, like `test/lobstr.spec.ts`.

Then add it to the guestbook, and to `PLAYED` in `scripts/demo.mjs`.

## When something looks broken

- **Skipped situations** usually mean that Stellar’s test network or its faucet is busy. Try again in a few minutes.
- **Every guestbook fails at once:** the test network is wiped a few times a year, and the contract goes with it. `npm run deploy` puts it back and updates `deployments/testnet.json`. It needs [Stellar’s command-line tool](https://developers.stellar.org/docs/tools/cli). Then update the links in `README.md`.
- **A docs test says to run `npm run docs`:** the words on the website changed, and the copy in the package didn’t.
