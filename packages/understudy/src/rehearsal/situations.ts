import { NETWORKS } from "../networks.js";
import { NotPlayed, orSkip } from "./result.js";
import type { Stage } from "./stage.js";
import { pause, until } from "./watch.js";

export interface Situation {
  number: number;
  title: string;
  /** What the report card tells someone who has never seen this tool. */
  about: string;
  /** What usually puts it right. */
  helps: string;
  /** Whether the account needs test XLM before the curtain goes up. */
  funded: boolean;
  /** Plays it out, leaving its checks on the stage. Returns the hash of a transaction that landed. */
  play: (stage: Stage) => Promise<string | void>;
}

/** Freighter's own library looks for changes every 3 seconds, so give apps time to look before and after. */
const TIME_BETWEEN_LOOKS = 4_000;
const TIME_TO_NOTICE = 12_000;
const TIME_TO_LAND = 60_000;
/** How long someone waits on a silent wallet before looking for a way out. */
const TIME_BEFORE_LEAVING = 20_000;

export const SITUATIONS: Situation[] = [
  {
    number: 1,
    title: "Everything goes well",
    about: "The user connects and signs. The transaction should land on Stellar’s test network.",
    helps: "Follow the connect and sign steps by hand first. If they work for you, check that `success` in your test names something the page really shows.",
    funded: true,
    async play(stage) {
      await stage.mustConnect();
      await stage.mustAskToSign();
      const claimed = await until(TIME_TO_LAND, () => stage.claimsSuccess());
      await stage.listen(undefined, 1_000);
      const hash = stage.wallet.calls.findLast((call) => call.transactionHash)?.transactionHash;
      const signed = stage.wallet.calls.some((call) => call.method === "signAuthEntry" && call.outcome === "approved");

      if (claimed) stage.check("pass", "The app told the user it worked.");
      else stage.check("fail", `The app never told the user it worked. It said: ${stage.quote}`);

      stage.noCrash();
      stage.mentionOwnErrors();
      if (hash && (await landed(hash))) {
        stage.check("pass", "The transaction is on Stellar’s test network.");
        return hash;
      }
      if (!hash && signed) {
        stage.check("look", "The wallet signed a permission, not a whole transaction, so please confirm that it landed.");
      } else {
        stage.check("fail", "No transaction from this user reached Stellar’s test network.");
      }
    },
  },
  {
    number: 2,
    title: "The user refuses to connect",
    about: "The app should say so and let the user try again.",
    helps: "Catch the refusal, say that nothing was connected, and leave the connect button ready to press again.",
    funded: false,
    async play(stage) {
      await stage.mustBeAsked("connect");
      await stage.ignoreWhatIsShown();
      stage.wallet.refuse("connect");
      await stage.listen();
      stage.explainsRefusal();
      stage.noCrash();
      await stage.canTryAgain("connect");
    },
  },
  {
    number: 3,
    title: "The user refuses to sign",
    about: "The app should say so, send nothing, and let the user try again.",
    helps: "Check for the wallet’s error before you use what it gave back. Then say that nothing was signed.",
    funded: true,
    async play(stage) {
      await stage.mustConnect();
      await stage.mustBeAsked("sign");
      await stage.ignoreWhatIsShown();
      stage.wallet.refuse("sign");
      await stage.listen();
      stage.explainsRefusal();
      stage.noCrash();
      await stage.nothingSent();
      await stage.canTryAgain("sign");
    },
  },
  {
    number: 4,
    title: "The wallet is on the wrong network",
    about: "The app should tell the user about it, and send nothing.",
    helps: "Before you ask for a signature, compare the wallet’s network with yours. Some wallets report a wrong network as a refusal.",
    funded: true,
    async play(stage) {
      // A warning may show before the user does anything, so listen for that among the page's
      // other text, which may also be new: other people's messages, for example.
      const { wrongNetwork } = stage.words;
      await stage.learnWhatIsNormal();
      stage.wallet.switchNetwork("mainnet");
      await stage.openForNewcomer();
      await stage.ignoreWhatIsShown(wrongNetwork);

      if (await stage.canPress("connect")) await stage.connect();
      await stage.listen(wrongNetwork, 3_000);
      const explained = stage.saysAnyOf(wrongNetwork);
      const pressed = await stage.tryToPress("sign", { ms: 2_000 });
      // The app may explain itself on the way to a button that it then keeps out of reach.
      if (!explained) await stage.listen(wrongNetwork, pressed ? 15_000 : 1_000);
      if (stage.wallet.calls.some((call) => call.networkPassphrase === NETWORKS.mainnet.passphrase)) {
        throw new NotPlayed("skipped", "The app asked the wallet to sign for the main network. If it works there too, no network is wrong.");
      }

      if (stage.saysAnyOf(wrongNetwork)) stage.check("pass", `The page told the user: ${stage.quote}`);
      else if (stage.scriptProblem) throw stage.scriptProblem;
      else if (stage.said.length === 0) stage.check("fail", "The page said nothing, so the user can’t know the network is wrong.");
      else stage.check("fail", `The page never mentioned the network. It said: ${stage.quote}`);
      stage.noCrash();
      await stage.nothingSent();
    },
  },
  {
    number: 5,
    title: "The wallet never answers",
    about: "The page should keep working and let the user back out.",
    helps: "Add a cancel button while you wait, and ignore a signature that arrives after it was pressed.",
    funded: true,
    async play(stage) {
      await stage.mustConnect();
      await stage.ignoreWhatIsShown();
      await stage.mustBeAsked("sign");
      await stage.listen(undefined, 1_000);

      const exit = await until(TIME_BEFORE_LEAVING, async () => {
        if (await stage.canPress("sign", 250)) return "sign";
        if (await stage.canPress(stage.wayOut, 250)) return "way out";
        return undefined;
      });
      stage.noCrash();
      if (!exit) {
        const seconds = TIME_BEFORE_LEAVING / 1_000;
        // Waiting for the wallet is normal, and a page that still works lets its user move on.
        if (await stage.stillWorks()) {
          stage.check("look", `After ${seconds} seconds the page was still waiting, with no way to cancel. The rest of it still worked. Is that good enough?`);
        } else {
          stage.check("fail", `After ${seconds} seconds the page was still waiting, with no way to cancel. Nothing else on it worked either.`);
        }
        return;
      }
      if (exit === "way out") {
        const name = (await stage.wayOut.innerText()).trim();
        await stage.wayOut.click();
        stage.check("pass", `The user can back out by pressing “${name}”.`);
      } else {
        stage.check("pass", "The page didn’t lock up while it waited.");
      }
      await stage.nothingSent();
      await stage.canTryAgain("sign");
    },
  },
  {
    number: 6,
    title: "The account is brand new and empty",
    about: "The app should explain that the account needs XLM first.",
    helps: "Look the account up before you build the transaction. If Stellar doesn’t know it, say that it needs XLM first.",
    funded: true, // the account that shows what is normal, not the empty one
    async play(stage) {
      const { emptyAccount } = stage.words;
      await stage.learnWhatIsNormal();
      stage.wallet.switchAccount();
      await stage.openForNewcomer();
      await stage.mustConnect();
      await stage.listen(emptyAccount, 3_000);
      const explained = stage.saysAnyOf(emptyAccount);
      if (!explained) {
        const pressed = await stage.tryToPress("sign");
        await until(pressed ? 20_000 : 1_000, async () => {
          await stage.listen(emptyAccount, 1_000);
          return stage.saysAnyOf(emptyAccount) || (await stage.claimsSuccess());
        });
      }

      const hash = stage.wallet.calls.findLast((call) => call.transactionHash)?.transactionHash; // only signed ones have it
      if (await stage.claimsSuccess()) {
        const worked = !hash || (await landed(hash));
        if (worked) stage.check("pass", "It worked anyway: the app covers new accounts itself.");
        else stage.check("fail", "The page says it worked, but nothing reached Stellar.");
        stage.noCrash();
        return worked ? hash : undefined;
      }
      if (stage.saysAnyOf(emptyAccount)) stage.check("pass", `The page told the user: ${stage.quote}`);
      else if (stage.said.length === 0) stage.check("fail", "The page said nothing, so the user can’t know the account is empty.");
      else stage.check("fail", `The page never mentioned XLM or an empty account. It said: ${stage.quote}`);
      stage.noCrash();
    },
  },
  {
    number: 7,
    title: "The user switches account midway",
    about: "The app should show the new account or ask the user to connect again.",
    helps: "Read the wallet’s address again before each signature, or watch it for changes.",
    funded: true,
    async play(stage) {
      await stage.learnWhatIsNormal();
      await stage.openForNewcomer();
      await stage.mustConnect();
      await stage.canPress("sign");
      await pause(TIME_BETWEEN_LOOKS); // nobody switches the instant they connect
      await stage.ignoreWhatIsShown();
      // A connect button that never went away says nothing about the switch.
      const alwaysThere = await stage.canPress("connect", 250);
      const asksToConnect = async () => !alwaysThere && (await stage.canPress("connect", 250));
      const before = stage.wallet.address;
      const after = stage.wallet.switchAccount();
      await orSkip(stage.wallet.fund());
      // The user was in the wallet's window and now comes back to the page.
      await stage.page.evaluate(() => window.dispatchEvent(new Event("focus")));

      const noticed = await until(TIME_TO_NOTICE, async () => {
        if (await stage.shows(after)) return "It shows the account the user switched to.";
        if (await asksToConnect()) return "It asked the user to connect again.";
        return undefined;
      });
      await stage.listen(undefined, 1_000);
      if (noticed) {
        stage.check("pass", noticed);
        stage.noCrash();
        return;
      }

      // It may only look at the wallet when it is about to need it, which is fine too.
      const { switchedAccount } = stage.words;
      const explains = async () => (await stage.isSaying(switchedAccount)) || (await asksToConnect());
      const call = await stage.isAsked("sign", explains);
      await stage.listen(switchedAccount, 3_000);
      if (call?.account === before) {
        stage.check("fail", "The app kept using the account the user had left, and asked the wallet to sign for it.");
      } else if (call?.account === after) {
        stage.check("pass", "The app used the account the user switched to.");
        if (await stage.shows(before)) stage.check("look", "But the page still seems to show the old account.");
      } else if (stage.saysAnyOf(switchedAccount) || (await asksToConnect())) {
        stage.check("pass", "When the user tried to sign, the app asked them to connect again.");
      } else if (stage.scriptProblem) {
        throw stage.scriptProblem;
      } else if (stage.said.length === 0) {
        stage.check("look", "The app didn’t use the old account, but it said nothing about the switch. Is that clear enough?");
      } else {
        stage.check("look", `The app didn’t use the old account, but does it explain the switch? It said: ${stage.quote}`);
      }
      stage.noCrash();
    },
  },
];

/** Ask the network itself whether a transaction succeeded, rather than trusting the page. */
async function landed(hash: string): Promise<boolean> {
  const answer = await until(30_000, async () => {
    const response = await fetch(`${NETWORKS.testnet.horizonUrl}/transactions/${hash}`, {
      signal: AbortSignal.timeout(10_000),
    }).catch(() => undefined);
    if (!response?.ok) return undefined;
    const { successful } = (await response.json()) as { successful: boolean };
    return { successful };
  });
  return answer?.successful ?? false;
}
