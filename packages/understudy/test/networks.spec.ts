// The free faucet is shared by everyone, so being briefly refused is normal.
import { expect, test } from "@playwright/test";
import { fundOnTestnet } from "../src/networks.js";

const realFetch = globalThis.fetch;
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Make the faucet answer with these, in order. Returns how often it was asked. */
function faucetAnswers(...statuses: number[]): () => number {
  let asked = 0;
  globalThis.fetch = async () => new Response(null, { status: statuses[asked++]! });
  return () => asked;
}

test("asks again when the faucet is busy", async () => {
  const asked = faucetAnswers(429, 200);
  await fundOnTestnet("GABC");
  expect(asked()).toBe(2);
});

test("gives up after three tries and says why", async () => {
  const asked = faucetAnswers(503, 503, 503);
  await expect(fundOnTestnet("GABC")).rejects.toThrow("could not fund GABC (HTTP 503)");
  expect(asked()).toBe(3);
});

test("does not repeat a request the faucet will never accept", async () => {
  const asked = faucetAnswers(400);
  await expect(fundOnTestnet("GABC")).rejects.toThrow("HTTP 400");
  expect(asked()).toBe(1);
});
