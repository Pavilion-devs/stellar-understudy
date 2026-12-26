// The stand-in for LOBSTR, seen through both versions of LOBSTR's own library in use today.
import { expect, test, type Page } from "@playwright/test";
import { Keypair, Networks, TransactionBuilder, hash } from "@stellar/stellar-sdk";
import { understudy } from "../src/index.js";
import { ORIGIN, openLibraryPage } from "./page.js";
import { payment } from "./requests.js";

for (const version of ["2.0.0", "3.0.0"]) {
  test.describe(`signer-extension-api ${version}`, () => {
    /** Call the library. Version 2 throws plain text and version 3 throws an `Error`. */
    const call = (page: Page, method: "isConnected" | "getPublicKey" | "signTransaction" | "signMessage", text = "") =>
      page.evaluate(
        async ({ version, method, text }) => {
          try {
            return { result: await window.lobstr[version]![method](text as never) };
          } catch (error) {
            return error instanceof Error ? { thrown: error.message, as: "Error" } : { thrown: error, as: typeof error };
          }
        },
        { version, method, text },
      );
    const complaint = (thrown: string) => ({ thrown, as: version === "2.0.0" ? "string" : "Error" });

    test("is found, and asks its user only the first time a site connects", async ({ page }) => {
      const wallet = await understudy(page, { wallet: "lobstr" });
      await openLibraryPage(page);
      expect(await call(page, "isConnected")).toEqual({ result: true });
      expect(await call(page, "getPublicKey")).toEqual({ result: wallet.address });
      expect(await call(page, "getPublicKey")).toEqual({ result: wallet.address });
      expect(wallet.calls).toEqual([{ method: "connect", origin: ORIGIN, outcome: "approved" }]);
    });

    test("signs transactions and messages correctly", async ({ page }) => {
      const wallet = await understudy(page, { wallet: "lobstr" });
      const signer = Keypair.fromPublicKey(wallet.address);
      await openLibraryPage(page);
      await call(page, "getPublicKey");

      const { result: xdr } = await call(page, "signTransaction", payment(wallet.address, Networks.TESTNET));
      const transaction = TransactionBuilder.fromXdr(xdr as string, Networks.TESTNET);
      expect(signer.verify(transaction.hash(), transaction.signatures[0]!.signature)).toBe(true);

      const { result } = await call(page, "signMessage", "héllo");
      const { signedMessage, signerAddress } = result as { signedMessage: string; signerAddress: string };
      const digest = hash(Buffer.from("Stellar Signed Message:\nhéllo"));
      expect(signer.verify(digest, Buffer.from(signedMessage, "base64"))).toBe(true);
      expect(signerAddress).toBe(wallet.address);
    });

    test("refuses to connect or to sign, then agrees when asked again", async ({ page }) => {
      const wallet = await understudy(page, { wallet: "lobstr" });
      const xdr = payment(wallet.address, Networks.TESTNET);
      await openLibraryPage(page);
      wallet.refuse("connect");
      expect(await call(page, "getPublicKey")).toEqual(complaint("User declined access"));
      wallet.approve("connect");
      expect(await call(page, "getPublicKey")).toEqual({ result: wallet.address });
      wallet.refuse("sign");
      expect(await call(page, "signTransaction", xdr)).toEqual(complaint("User declined access"));
      wallet.approve("sign");
      expect(await call(page, "signTransaction", xdr)).toHaveProperty("result");
      expect(wallet.calls.map(({ outcome }) => outcome)).toEqual(["refused", "approved", "refused", "approved"]);
    });

    test("leaves a request unanswered until the user comes back to it", async ({ page }) => {
      const wallet = await understudy(page, { wallet: "lobstr" });
      wallet.ignore("sign");
      await openLibraryPage(page);
      await call(page, "getPublicKey");
      let answered = false;
      const signing = call(page, "signMessage", "hello").finally(() => (answered = true));
      await expect.poll(() => wallet.calls.at(-1)).toMatchObject({ method: "signMessage", outcome: "pending" });
      await page.waitForTimeout(500);
      expect(answered).toBe(false);
      wallet.approve("sign");
      expect(await signing).toHaveProperty("result.signedMessage");
    });

    test("keeps signing with the connected account after its user changes to another", async ({ page }) => {
      const wallet = await understudy(page, { wallet: "lobstr" });
      const first = wallet.address;
      await openLibraryPage(page);
      await call(page, "getPublicKey");
      expect(wallet.switchAccount()).not.toBe(first);
      expect(await call(page, "signMessage", "hello")).toHaveProperty("result.signerAddress", first);
    });

    test("complains in LOBSTR's words, without troubling its user", async ({ page }) => {
      const wallet = await understudy(page, { wallet: "lobstr" });
      await openLibraryPage(page);
      expect(await call(page, "signMessage", "hello")).toEqual(complaint("The connection key is missing"));
      await call(page, "getPublicKey");
      expect(await call(page, "signMessage", "")).toEqual(complaint("The data to sign is missing"));
      expect(await call(page, "signTransaction", "nonsense")).toEqual(
        complaint("The transaction payload is not valid for this network"),
      );
      await page.evaluate(() => {
        for (const key of Object.keys(sessionStorage)) sessionStorage.setItem(key, "from another site");
      });
      expect(await call(page, "signMessage", "hello")).toEqual(complaint("Reconnect the wallet to continue"));
      expect(wallet.calls.filter(({ outcome }) => outcome === "approved")).toHaveLength(1);
    });
  });
}

test("knows Stellar and no other blockchain", async ({ page }) => {
  await understudy(page, { wallet: "lobstr" });
  await openLibraryPage(page);
  const seen = await page.evaluate(async () => {
    const api = window.lobstr["3.0.0"]!;
    return {
      supported: (await api.getSupportedNetworks()).map(({ network }) => network),
      ripple: await api.getPublicKey({ network: "ripple" }).catch((error: Error) => error.message),
    };
  });
  expect(seen).toEqual({ supported: ["stellar"], ripple: "Network is not supported" });
});

test("has no main network to be set to", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "lobstr" });
  expect(() => wallet.switchNetwork("mainnet")).toThrow("can’t be set to Main Net");
});
