import { rehearse } from "stellar-understudy";

rehearse("Tea shop", {
  connect: {
    button: (page) => page.getByRole("button", { name: "Connect wallet" }),
    steps: async (page) => {
      await page.getByRole("button", { name: "Connect wallet" }).click();
      await page.getByRole("button", { name: /Freighter|Varial/ }).click();
    },
  },
  sign: {
    button: (page) => page.getByRole("button", { name: "Pay" }),
    steps: async (page) => {
      await page.getByLabel("Cups").fill("2");
      await page.getByRole("button", { name: "Pay" }).click();
    },
  },
  success: (page) => page.getByText("Thank you"),
});
