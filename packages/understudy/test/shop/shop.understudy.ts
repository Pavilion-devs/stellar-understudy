// A small project for the dashboard to work with. Its app needs no server of its own.
import { test } from "@playwright/test";
import { rehearse } from "stellar-understudy";
import { ORIGIN, serve } from "../page.js";

test.beforeEach(({ page }) =>
  serve(
    page,
    `<h1>Shop</h1><button onclick="connect()">Connect</button><button disabled>Pay</button><p id="status"></p>
     <script>
       async function connect() {
         const { address } = await libraries["varial-sdk"].requestAccess();
         document.getElementById("status").textContent = address ? "Connected" : "You declined, so nothing is connected.";
       }
     </script>`,
  ),
);

for (const wallet of ["freighter", "metamask"] as const) {
  rehearse("Shop", {
    wallet,
    url: ORIGIN,
    connect: { button: (page) => page.getByRole("button", { name: "Connect" }) },
    sign: { button: (page) => page.getByRole("button", { name: "Pay" }) },
    success: (page) => page.getByText("Paid"),
  });
}
