import type { Page } from "@playwright/test";
import { rehearse, type Script, type WalletName } from "stellar-understudy";

const wallets: [WalletName, string][] = [
  ["freighter", "Freighter"],
  ["metamask", "MetaMask"],
  ["lobstr", "LOBSTR"],
];

const script = (wallet: WalletName, name: string): Script => ({
  wallet,
  connect: { button: (page) => page.getByRole("button", { name: `Connect ${name}` }) },
  sign: {
    button: (page) => page.getByRole("button", { name: "Sign the guestbook" }),
    steps: async (page: Page) => {
      await page.getByLabel("Your message").fill("Hello from Understudy");
      await page.getByRole("button", { name: "Sign the guestbook" }).click();
    },
  },
  success: (page) => page.getByRole("link", { name: "See the transaction" }),
});

for (const wallet of wallets) rehearse("Careless guestbook", { ...script(...wallet), url: "/?careless" });
for (const wallet of wallets) rehearse("Careful guestbook", { ...script(...wallet), url: "/" });
