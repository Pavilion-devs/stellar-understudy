// Does the stand-in satisfy the wallet makers' own libraries? If these pass, an
// app that uses either library cannot tell it from the real extension.
import { expect, test } from "@playwright/test";
import { Keypair, Networks, TransactionBuilder, hash } from "@stellar/stellar-sdk";
import { understudy } from "../src/index.js";
import { ORIGIN, openLibraryPage } from "./page.js";
import { authorization, payment } from "./requests.js";

for (const library of ["freighter-api", "varial-sdk"]) {
  test.describe(library, () => {
    test("is found, and hides its address until the site is given access", async ({ page }) => {
      const wallet = await understudy(page);
      await openLibraryPage(page);

      const seen = await page.evaluate(async (name) => {
        const api = window.libraries[name]!;
        return {
          connected: await api.isConnected(),
          allowedBefore: await api.isAllowed(),
          before: await api.getAddress(),
          access: await api.requestAccess(),
          allowedAfter: await api.isAllowed(),
          after: await api.getAddress(),
          network: await api.getNetwork(),
        };
      }, library);

      expect(seen.connected.isConnected).toBe(true);
      expect(seen.allowedBefore.isAllowed).toBe(false);
      expect(seen.before.address).toBe("");
      expect(seen.access.address).toBe(wallet.address);
      expect(seen.allowedAfter.isAllowed).toBe(true);
      expect(seen.after.address).toBe(wallet.address);
      expect(seen.network).toMatchObject({ network: "TESTNET", networkPassphrase: Networks.TESTNET });
      expect(wallet.calls).toEqual([{ method: "connect", origin: ORIGIN, outcome: "approved" }]);
    });

    test("signs transactions, authorizations and messages correctly", async ({ page }) => {
      const wallet = await understudy(page);
      const signer = Keypair.fromPublicKey(wallet.address);
      const xdr = payment(wallet.address, Networks.TESTNET);
      const preimage = authorization(Networks.TESTNET);
      await openLibraryPage(page);

      const signed = await page.evaluate(
        async ({ name, xdr, preimage, networkPassphrase }) => {
          const api = window.libraries[name]!;
          await api.requestAccess();
          return {
            transaction: await api.signTransaction(xdr, { networkPassphrase }),
            entry: await api.signAuthEntry(preimage, { networkPassphrase }),
            message: await api.signMessage("héllo", { networkPassphrase }),
          };
        },
        { name: library, xdr, preimage, networkPassphrase: Networks.TESTNET },
      );

      const transaction = TransactionBuilder.fromXdr(signed.transaction.signedTxXdr, Networks.TESTNET);
      expect(signed.transaction.signerAddress).toBe(wallet.address);
      expect(transaction.signatures).toHaveLength(1);
      expect(signer.verify(transaction.hash(), transaction.signatures[0]!.signature)).toBe(true);

      const entrySignature = Buffer.from(signed.entry.signedAuthEntry as string, "base64");
      expect(signer.verify(hash(Buffer.from(preimage, "base64")), entrySignature)).toBe(true);

      const messageSignature = Buffer.from(signed.message.signedMessage as string, "base64");
      expect(signer.verify(hash(Buffer.from("Stellar Signed Message:\nhéllo")), messageSignature)).toBe(true);
    });

    test("never signs for the main network, and tells the test's author why", async ({ page }) => {
      const wallet = await understudy(page, { network: "mainnet" });
      const xdr = payment(wallet.address, Networks.PUBLIC);
      await openLibraryPage(page);

      const results = await page.evaluate(
        async ({ name, xdr, networkPassphrase }) => {
          const api = window.libraries[name]!;
          return [await api.signTransaction(xdr, { networkPassphrase }), await api.signTransaction(xdr)];
        },
        { name: library, xdr, networkPassphrase: Networks.PUBLIC },
      );

      for (const result of results) {
        expect(result).toEqual({
          signedTxXdr: "",
          signerAddress: "",
          error: { code: -4, message: "The user rejected this request." },
        });
      }
      expect(wallet.calls).toHaveLength(2);
      expect(wallet.calls[0]).toMatchObject({ outcome: "refused", reason: /only signs for the test network/ });
    });
  });
}

test("reports a broken transaction as a wallet error and records the cause", async ({ page }) => {
  const wallet = await understudy(page);
  await openLibraryPage(page);
  const result = await page.evaluate(
    (networkPassphrase) => window.libraries["varial-sdk"]!.signTransaction("not a transaction", { networkPassphrase }),
    Networks.TESTNET,
  );
  expect(result.error?.code).toBe(-1);
  expect(wallet.calls[0]).toMatchObject({ method: "signTransaction", outcome: "refused" });
  expect(wallet.calls[0]!.reason).toBeTruthy();
});

test("forgets a site that disconnects, which only the newer library can do", async ({ page }) => {
  const wallet = await understudy(page);
  await openLibraryPage(page);
  const allowed = await page.evaluate(async () => {
    const api = window.libraries["varial-sdk"]!;
    await api.requestAccess();
    await api.disconnect();
    return (await api.isAllowed()).isAllowed;
  });
  expect(allowed).toBe(false);
  expect(wallet.calls.map((call) => call.method)).toEqual(["connect", "disconnect"]);
});

test("the web page never sees the secret key", async ({ page }) => {
  const account = Keypair.random();
  const wallet = await understudy(page, { secret: account.secret() });
  expect(wallet.address).toBe(account.publicKey());
  await openLibraryPage(page);
  const exposed = await page.evaluate(async () => {
    const seen: string[] = [];
    window.addEventListener("message", (event) => seen.push(JSON.stringify(event.data)));
    await window.libraries["varial-sdk"]!.requestAccess();
    return seen.join() + Object.getOwnPropertyNames(window).map((key) => String((window as never)[key])).join();
  });
  expect(exposed).toContain(account.publicKey());
  expect(exposed).not.toContain(account.secret());
});
