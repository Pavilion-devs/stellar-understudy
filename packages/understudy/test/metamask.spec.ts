// The stand-in for MetaMask, seen through MetaMask's own connector.
import { expect, test, type Page } from "@playwright/test";
import type { MetaMaskStellarAdapter } from "@metamask/connect-stellar";
import { Keypair, Networks, hash } from "@stellar/stellar-sdk";
import { understudy } from "../src/index.js";
import { ORIGIN, openLibraryPage } from "./page.js";
import { authorization, payment } from "./requests.js";

declare global {
  interface Window {
    adapter: MetaMaskStellarAdapter;
  }
}

async function open(page: Page): Promise<void> {
  await openLibraryPage(page);
  await page.evaluate(() => {
    window.adapter = new window.metamask.MetaMaskStellarAdapter();
  });
}

const connect = (page: Page) => page.evaluate(() => window.adapter.requestAccess());

test("is found, connects, and is still connected after a reload", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  await open(page);
  const seen = await page.evaluate(async () => ({
    available: await window.metamask.MetaMaskStellarAdapter.isMetaMaskAvailable(),
    before: await window.adapter.getAddress(),
    allowedBefore: await window.adapter.isAllowed(),
    access: await window.adapter.requestAccess(),
    allowedAfter: await window.adapter.isAllowed(),
    network: await window.adapter.getNetwork(),
  }));
  expect(seen).toMatchObject({
    available: true,
    before: { address: "", error: { code: -3 } },
    allowedBefore: { isAllowed: false },
    access: { address: wallet.address },
    allowedAfter: { isAllowed: true },
    network: { network: "PUBLIC", networkPassphrase: Networks.PUBLIC },
  });

  await open(page);
  expect(await connect(page)).toEqual({ address: wallet.address });
  expect(wallet.calls).toEqual([{ method: "connect", origin: ORIGIN, outcome: "approved" }]);
});

test("signs messages, and authorizations for the test network", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  const signer = Keypair.fromPublicKey(wallet.address);
  const preimage = authorization(Networks.TESTNET);
  await open(page);
  await connect(page);
  const signed = await page.evaluate(
    async (preimage) => ({
      message: await window.adapter.signMessage("héllo"),
      entry: await window.adapter.signAuthEntry(preimage),
    }),
    preimage,
  );
  const messageSignature = Buffer.from(signed.message.signedMessage, "base64");
  expect(signer.verify(hash(Buffer.from("Stellar Signed Message:\nhéllo")), messageSignature)).toBe(true);
  const entrySignature = Buffer.from(signed.entry.signedAuthEntry!, "base64");
  expect(signer.verify(hash(Buffer.from(preimage, "base64")), entrySignature)).toBe(true);
  expect(signed.entry.signerAddress).toBe(wallet.address);
});

test("refuses to connect, then agrees when asked again", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  wallet.refuse("connect");
  await open(page);
  expect(await connect(page)).toEqual({ address: "", error: { code: -1, message: "User rejected the request." } });
  wallet.approve("connect");
  expect(await connect(page)).toEqual({ address: wallet.address });
});

test("a refusal to sign reaches the app as an empty signature and no error", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  wallet.refuse("sign");
  await openLibraryPage(page);
  const seen = await page.evaluate(
    async ({ xdr, networkPassphrase }) => {
      const replies: { result?: { error?: unknown } }[] = [];
      window.addEventListener("message", ({ data }) => {
        if (data.target === "metamask-inpage") replies.push(data.data.data);
      });
      const adapter = new window.metamask.MetaMaskStellarAdapter();
      await adapter.requestAccess();
      const result = await adapter.signTransaction(xdr, { networkPassphrase });
      return { result, sentByWallet: replies.at(-1)?.result?.error };
    },
    { xdr: payment(wallet.address, Networks.PUBLIC), networkPassphrase: Networks.PUBLIC },
  );
  // The wallet does say why. The connector is what leaves it out.
  expect(seen.sentByWallet).toEqual({ code: -4, message: "The user rejected this request." });
  expect(seen.result).toEqual({ signedTxXdr: "", signerAddress: wallet.address });
  expect(wallet.calls.at(-1)).toMatchObject({ outcome: "refused", reason: "The user said no." });
});

test("never signs a transaction for the main network, even when its user agrees", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  await open(page);
  await connect(page);
  const result = await page.evaluate(
    (xdr) => window.adapter.signTransaction(xdr),
    payment(wallet.address, Networks.PUBLIC),
  );
  expect(result.signedTxXdr).toBe("");
  expect(wallet.calls.at(-1)).toMatchObject({ outcome: "refused", reason: /only signs for the test network/ });
});

test("on the test network, the connector fails before the wallet is asked", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  await open(page);
  await connect(page);
  const result = await page.evaluate(
    ({ xdr, networkPassphrase }) => window.adapter.signTransaction(xdr, { networkPassphrase }),
    { xdr: payment(wallet.address, Networks.TESTNET), networkPassphrase: Networks.TESTNET },
  );
  expect(result.error).toEqual({ code: -4, message: `Unknown network passphrase: ${Networks.TESTNET}` });
  expect(wallet.calls.map((call) => call.method)).toEqual(["connect"]);
});

test("has no test network to be set to", async ({ page }) => {
  await expect(understudy(page, { wallet: "metamask", network: "testnet" })).rejects.toThrow("can’t be set to Test Net");
});

test("leaves a request unanswered until the user comes back to it", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  wallet.ignore("sign");
  await open(page);
  await connect(page);
  let answered = false;
  const signing = page.evaluate(() => window.adapter.signMessage("hello")).finally(() => (answered = true));
  await expect.poll(() => wallet.calls.at(-1)).toMatchObject({ method: "signMessage", outcome: "pending" });
  await page.waitForTimeout(500);
  expect(answered).toBe(false);
  wallet.approve("sign");
  expect((await signing).signedMessage).not.toBe("");
});

test("tells the page when its user changes account, and still signs with the earlier one if asked", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  const first = wallet.address;
  await open(page);
  await connect(page);
  await page.evaluate(() => {
    window.adapter.on("accountsChanged", (address) => (document.title = String(address)));
  });

  const second = wallet.switchAccount();
  await expect(page).toHaveTitle(second);
  const sign = (address?: string) =>
    page.evaluate((address) => window.adapter.signMessage("hello", address ? { address } : {}), address);
  expect((await sign()).signerAddress).toBe(second);
  expect((await sign(first)).signerAddress).toBe(first);
  expect(wallet.address).toBe(second);
  expect((await sign(Keypair.random().publicKey())).error?.message).toBe("No available account found for request.");

  wallet.switchAccount(first);
  await expect(page).toHaveTitle(first);
});

test("forgets a site that disconnects, and asks its user again", async ({ page }) => {
  const wallet = await understudy(page, { wallet: "metamask" });
  await open(page);
  await connect(page);
  expect(await page.evaluate(() => window.adapter.disconnect())).toEqual({});
  expect(await page.evaluate(() => window.adapter.isAllowed())).toEqual({ isAllowed: false });
  await connect(page);
  expect(wallet.calls.map((call) => call.method)).toEqual(["connect", "disconnect", "connect"]);
});
