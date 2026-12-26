// A person plays the wallet: what they are told, and whether their answers reach the app.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { playByHand, type InHand, type Order } from "../src/rehearsal/by-hand.js";
import { understudy } from "../src/index.js";
import { ORIGIN, serve } from "./page.js";

test("questions wait for the person, and each answer counts once", async ({ page }) => {
  let news: InHand | undefined;
  let orders: Order[] = [];
  const dashboard = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    news = JSON.parse(text) as InHand;
    response.end(JSON.stringify(orders));
    orders = [];
  });
  await new Promise<void>((done) => dashboard.listen(0, "127.0.0.1", done));

  await serve(
    page,
    `<button>Connect</button><p id="said"></p><script>
       document.querySelector("button").onclick = async () => {
         const { address, error } = await libraries["varial-sdk"].requestAccess();
         document.getElementById("said").textContent = address || error.message;
       };
     </script>`,
  );
  const wallet = await understudy(page);
  const asked: string[] = [];
  wallet.fund = async () => void asked.push(wallet.address);
  const EMPTY_ACCOUNT = 6;
  const playing = playByHand(page, wallet, ORIGIN, EMPTY_ACCOUNT, `http://127.0.0.1:${(dashboard.address() as AddressInfo).port}/`);

  const connect = page.getByRole("button", { name: "Connect" });
  await connect.click();
  await expect.poll(() => news?.waiting).toEqual(["connect"]);
  expect(news).toMatchObject({ address: wallet.address, network: "testnet", networks: ["testnet", "mainnet"], funded: "no" });
  orders = [{ do: "refuse", question: "connect" }];
  await expect(page.locator("#said")).toHaveText("The user rejected this request.");

  await connect.click();
  await expect.poll(() => news?.waiting).toEqual(["connect"]); // the earlier answer is not used again
  orders = [{ do: "approve", question: "connect" }];
  await expect(page.locator("#said")).toHaveText(wallet.address);

  const before = wallet.address;
  orders = [{ do: "switchAccount" }, { do: "switchNetwork" }];
  await expect.poll(() => news?.network).toBe("mainnet");
  await expect.poll(() => news?.funded).toBe("yes");
  expect(news!.address).not.toBe(before);
  expect(asked).toEqual([news!.address]);

  await page.close();
  await playing; // it ends by itself when the window is closed
  dashboard.close();
});
