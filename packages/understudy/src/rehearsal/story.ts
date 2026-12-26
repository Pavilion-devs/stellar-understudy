import type { Line } from "./result.js";
import type { Stage } from "./stage.js";

/**
 * Retell a situation as a short conversation between the user, the wallet and the page.
 * Every line comes from what was recorded, never from what was supposed to happen.
 */
export function tellStory(situation: number, wallet: string, refusal: string, stage: Stage): Line[] {
  const { calls, pressed, said } = stage;
  const sign = calls.find(({ method }) => method.startsWith("sign"));

  const user = (text: string): Line => ({ who: "user", text });
  const button = (part: "connect" | "sign") => {
    const name = pressed.get(part);
    return name ? `“${name}”` : `the button to ${part}`;
  };
  const triesToSign = pressed.has("sign") ? [user(`The user pressed ${button("sign")}`)] : [];
  const saysNo = (text = `${wallet} told your page`): Line => ({ who: "wallet", text, quote: refusal });
  const page: Line = { who: "page", text: "Your page said", quote: said.join("\n") };

  switch (situation) {
    case 1: {
      const outcome = {
        approved: `${wallet} signed`,
        refused: `${wallet} would not sign. ${sign?.reason ?? ""}`.trim(),
        pending: `${wallet} was still waiting for its user`,
      };
      const wallets: Line = sign ? { who: "wallet", text: outcome[sign.outcome] } : { who: "page", text: `Your page never asked ${wallet} to sign` };
      return [...triesToSign, wallets, page];
    }
    case 2:
      return [user(`The user pressed ${button("connect")}, then refused`), saysNo(), page];
    case 3:
      return [user(`The user pressed ${button("sign")}, then refused`), saysNo(), page];
    case 4: {
      const set = stage.wallet.networks.length > 1 ? "was set to" : "works only on";
      const wrong: Line = { who: "wallet", text: `${wallet} ${set} Stellar’s main network, and your page uses the test network` };
      const blamed = sign?.outcome === "refused" ? [saysNo(`${wallet} told your page, though nobody refused`)] : [];
      return [wrong, ...triesToSign, ...blamed, page];
    }
    case 5:
      return [...triesToSign, { who: "wallet", text: `Nobody answered ${wallet}’s question` }, page];
    case 6:
      return [{ who: "wallet", text: `${wallet} shared an account that has no XLM yet` }, ...triesToSign, page];
    case 7: {
      const [now, before] = stage.wallet.addresses;
      const asked = calls.findLast(({ method }) => method.startsWith("sign"))?.account;
      const used: Line[] =
        asked === before
          ? [{ who: "page", text: "Your page asked for a signature from the old account" }]
          : asked === now
            ? [{ who: "page", text: "Your page asked for a signature from the new account" }]
            : [];
      return [user(`The user switched to another account in ${wallet}`), ...(used.length > 0 ? triesToSign : []), ...used, page];
    }
    default:
      return [page];
  }
}
