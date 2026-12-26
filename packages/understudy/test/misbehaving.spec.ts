// The stand-in on a bad day, seen through the wallet makers' own libraries.
import { expect, test } from "@playwright/test";
import { Keypair, Networks } from "@stellar/stellar-sdk";
import { understudy } from "../src/index.js";
import { openLibraryPage } from "./page.js";
import { authorization, payment } from "./requests.js";

const REFUSED = { code: -4, message: "The user rejected this request." };

for (const library of ["freighter-api", "varial-sdk"]) {
  test.describe(library, () => {
    test("refuses to connect, then agrees when asked again", async ({ page }) => {
      const wallet = await understudy(page);
      await openLibraryPage(page);
      const connect = () => page.evaluate((name) => window.libraries[name]!.requestAccess(), library);

      wallet.refuse("connect");
      expect((await connect()).error).toEqual(REFUSED);
      wallet.approve("connect");
      expect(await connect()).toEqual({ address: wallet.address });
      expect(wallet.calls.map((call) => call.outcome)).toEqual(["refused", "approved"]);
    });

    test("refuses to sign anything", async ({ page }) => {
      const wallet = await understudy(page);
      wallet.refuse("sign");
      await openLibraryPage(page);
      const results = await page.evaluate(
        async ({ name, xdr, entry, networkPassphrase }) => {
          const api = window.libraries[name]!;
          await api.requestAccess();
          return [
            await api.signTransaction(xdr, { networkPassphrase }),
            await api.signAuthEntry(entry, { networkPassphrase }),
            await api.signMessage("hello", { networkPassphrase }),
          ];
        },
        {
          name: library,
          xdr: payment(wallet.address, Networks.TESTNET),
          entry: authorization(Networks.TESTNET),
          networkPassphrase: Networks.TESTNET,
        },
      );
      for (const result of results) expect(result.error).toEqual(REFUSED);
      expect(wallet.calls.map((call) => call.reason)).toEqual([undefined, ...Array(3).fill("The user said no.")]);
    });

    test("leaves a request unanswered until the user comes back to it", async ({ page }) => {
      const wallet = await understudy(page);
      wallet.ignore("sign");
      await openLibraryPage(page);
      let answered = false;
      const signing = page
        .evaluate(
          ({ name, xdr, networkPassphrase }) => window.libraries[name]!.signTransaction(xdr, { networkPassphrase }),
          { name: library, xdr: payment(wallet.address, Networks.TESTNET), networkPassphrase: Networks.TESTNET },
        )
        .finally(() => (answered = true));

      await expect.poll(() => wallet.calls.map((call) => call.outcome)).toEqual(["pending"]);
      await page.waitForTimeout(500);
      expect(answered).toBe(false);

      wallet.approve("sign");
      expect((await signing).signedTxXdr).not.toBe("");
      expect(wallet.calls[0]).toMatchObject({ outcome: "approved", account: wallet.address });
      expect(wallet.calls[0]!.transactionHash).toMatch(/^[0-9a-f]{64}$/);
    });

    test("on the wrong network, blames the user as the real wallet does", async ({ page }) => {
      const wallet = await understudy(page, { network: "mainnet" });
      await openLibraryPage(page);
      const seen = await page.evaluate(
        async ({ name, xdr, entry, networkPassphrase }) => {
          const api = window.libraries[name]!;
          await api.requestAccess();
          return {
            network: await api.getNetwork(),
            transaction: await api.signTransaction(xdr, { networkPassphrase }),
            // The app names no network here, but the authorization itself does.
            entry: await api.signAuthEntry(entry),
          };
        },
        {
          name: library,
          xdr: payment(wallet.address, Networks.TESTNET),
          entry: authorization(Networks.TESTNET),
          networkPassphrase: Networks.TESTNET,
        },
      );
      expect(seen.network.network).toBe("PUBLIC");
      expect(seen.transaction.error).toEqual(REFUSED);
      expect(seen.entry.error).toEqual(REFUSED);
      const signing = wallet.calls.filter((call) => call.method !== "connect");
      expect(signing).toHaveLength(2);
      for (const call of signing) expect(call.reason).toMatch(/set to Main Net.*sign for Test Net/);
    });

    test("hides the account the user switched to until the site is given access", async ({ page }) => {
      const wallet = await understudy(page);
      const first = wallet.address;
      await openLibraryPage(page);
      const ask = (method: "getAddress" | "requestAccess") =>
        page.evaluate(({ name, method }) => window.libraries[name]![method](), { name: library, method });

      await ask("requestAccess");
      const second = wallet.switchAccount();
      expect(second).not.toBe(first);
      expect((await ask("getAddress")).address).toBe("");
      expect((await ask("requestAccess")).address).toBe(second);
    });

    test("goes back to the user's earlier account when the app still names it", async ({ page }) => {
      const wallet = await understudy(page);
      const first = wallet.address;
      await openLibraryPage(page);
      wallet.switchAccount();
      const signed = await page.evaluate(
        ({ name, xdr, address, networkPassphrase }) =>
          window.libraries[name]!.signTransaction(xdr, { address, networkPassphrase }),
        { name: library, xdr: payment(first, Networks.TESTNET), address: first, networkPassphrase: Networks.TESTNET },
      );
      expect(signed.signerAddress).toBe(first);
      expect(wallet.address).toBe(first);
    });

    test("notices a switch through the library's own watcher", async ({ page }) => {
      const wallet = await understudy(page);
      await openLibraryPage(page);
      await page.evaluate(async (name) => {
        const api = window.libraries[name]!;
        await api.requestAccess();
        const seen: string[] = [];
        Object.assign(window, { seen });
        new api.WatchWalletChanges(100).watch(({ address }) => seen.push(address));
      }, library);
      const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
      await expect.poll(seen).toEqual([wallet.address]);
      const first = wallet.address;
      wallet.switchAccount(Keypair.random().secret());
      await expect.poll(seen).toEqual([first, ""]);
    });
  });
}
