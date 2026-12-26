/**
 * LOBSTR's browser extension.
 *
 * Its source is not public, so this follows the messages, types and error texts
 * that LOBSTR publishes in @lobstrco/signer-extension-api. Version 3.0.0 and
 * 2.0.0, which Stellar Wallets Kit still uses, both work:
 *  - refusing to connect and refusing to sign give the same text;
 *  - every connection gets its own reference, which belongs to one site and one
 *    account. The library keeps it for the browser session and sends it along
 *    with everything it wants signed;
 *  - apps can't ask which Stellar network the wallet is on, can't name one, and
 *    are not told when the user changes account;
 *  - it has no way to sign contract authorizations.
 *
 * Not confirmed: several developers report that the real extension signs only for
 * Stellar's main network. This one signs for the test network, so that an app can
 * be rehearsed there before it goes live.
 */
import { randomUUID } from "node:crypto";
import { NETWORKS } from "../networks.js";
import { Refusal, type StandIn } from "../stand-in.js";
import type { Reply, Voice, WalletAdapter } from "./adapter.js";

interface LobstrRequest {
  type: string;
  /** Always a blockchain, such as `stellar` or `ripple`, never the test or main network. */
  network?: string;
  dataToSign?: string;
  signType?: string;
  walletRef?: string;
  /** What version 2 calls the reference. */
  connectionKey?: string;
}

const DECLINED = "User declined access";

function speakFor(wallet: StandIn): Voice {
  const connections = new Map<string, { origin: string; account: string }>();

  async function connect(origin: string): Promise<Reply> {
    const known = [...connections].find(([, connection]) => connection.origin === origin);
    const account = known?.[1].account ?? (await wallet.connect(origin));
    const reference = known?.[0] ?? randomUUID();
    connections.set(reference, { origin, account });
    return { publicKey: account, walletRef: reference, connectionKey: reference, network: "stellar" };
  }

  async function sign(request: LobstrRequest, origin: string): Promise<Reply> {
    const { dataToSign, signType, walletRef = request.connectionKey } = request;
    if (!walletRef) return { error: "The connection key is missing" };
    if (!dataToSign) return { error: "The data to sign is missing" };
    const connection = connections.get(walletRef);
    if (connection?.origin !== origin) return { error: "Reconnect the wallet to continue" };

    const { account } = connection;
    const signing = { payload: dataToSign, networkPassphrase: NETWORKS.testnet.passphrase, account };
    try {
      const { data, signer } = await (signType === "message"
        ? wallet.signMessage(origin, signing)
        : wallet.signTransaction(origin, signing));
      return { signedData: data, signerAddress: signer };
    } catch (error) {
      if (error instanceof Refusal) throw error;
      return { error: "The transaction payload is not valid for this network" };
    }
  }

  return {
    async answer(message, origin) {
      const request = message as LobstrRequest;
      if (request.type === "REQUEST_CONNECTION_STATUS") return { isConnected: true };
      if (request.network && request.network !== "stellar") return { error: "Network is not supported" };
      try {
        if (request.type === "REQUEST_ACCESS") return await connect(origin);
        if (request.type === "SIGN") return await sign(request, origin);
      } catch {
        return { error: DECLINED };
      }
      return { error: "This request type is not supported" };
    },
  };
}

export const lobstr: WalletAdapter = {
  name: "LOBSTR",
  refusal: DECLINED,
  networks: ["testnet"],
  notPlayed: {
    4: "LOBSTR doesn’t tell apps which network it is on.",
    7: "LOBSTR doesn’t tell apps when its user changes account.",
  },
  note: "Developers report that the real LOBSTR signs only for Stellar’s main network. This stand-in signs for the test network, so that the app can be rehearsed before it goes live.",
  speakFor,
  page: (bridge) => {
    const ask = (window as unknown as Record<string, (request: unknown) => Promise<object>>)[bridge]!;
    window.addEventListener("message", async (event) => {
      if (event.source !== window || event.data?.source !== "LOBSTR_EXTERNAL_MSG_REQUEST") return;
      // "messagedId" is how the wallet spells it.
      window.postMessage(
        { source: "LOBSTR_EXTERNAL_MSG_RESPONSE", messagedId: event.data.messageId, ...(await ask(event.data)) },
        window.location.origin,
      );
    });
  },
};
