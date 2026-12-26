// The real thing: a web page builds a transaction, the stand-in signs it, the
// page sends it, and Stellar's test network accepts it. Needs the internet.
import { expect, test } from "@playwright/test";
import { Keypair } from "@stellar/stellar-sdk";
import { understudy } from "../src/index.js";
import { openLibraryPage } from "./page.js";

test("a signed transaction lands on the test network", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const wallet = await understudy(page);
  await wallet.fund();
  await openLibraryPage(page);

  const newcomer = Keypair.random().publicKey();
  const landed = await page.evaluate(async (destination) => {
    const { Horizon, TransactionBuilder, Operation, Networks } = window.stellar;
    const api = window.libraries["varial-sdk"]!;
    const server = new Horizon.Server("https://horizon-testnet.stellar.org");

    const { address } = await api.requestAccess();
    const draft = new TransactionBuilder(await server.loadAccount(address), {
      fee: "10000",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.createAccount({ destination, startingBalance: "5" }))
      .setTimeout(60)
      .build();
    const { signedTxXdr, error } = await api.signTransaction(draft.toXdr(), {
      networkPassphrase: Networks.TESTNET,
      address,
    });
    if (error) throw new Error(error.message);
    return server.submitTransaction(TransactionBuilder.fromXdr(signedTxXdr, Networks.TESTNET));
  }, newcomer);

  expect(landed.successful).toBe(true);
  expect(wallet.calls.map((call) => call.method)).toEqual(["connect", "signTransaction"]);
  testInfo.annotations.push({ type: "transaction", description: landed.hash });
  console.log(`Landed: https://stellar.expert/explorer/testnet/tx/${landed.hash}`);

  // Ask the network itself, rather than trusting what the page was told.
  const account = await fetch(`https://horizon-testnet.stellar.org/accounts/${newcomer}`);
  expect(account.status).toBe(200);
});
