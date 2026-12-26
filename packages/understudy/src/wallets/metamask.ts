/**
 * MetaMask, whose Stellar support covers only the main network.
 *
 * Copied behaviour, read from the official connector @metamask/connect-stellar
 * 0.3.0 and from the wallet's source at github.com/MetaMask/internal-snaps commit
 * 3758802, MetaMask/core and MetaMask/metamask-extension, all in December 2026:
 *  - it offers `stellar:pubnet` and no other network;
 *  - refusing to connect fails the request, but refusing to sign does not: the
 *    refusal comes back inside a successful result, next to an empty signature.
 *    The connector drops that part, so an app sees a signature that is empty and
 *    no error;
 *  - a session holds every account the user shared, the one in use first, and
 *    pages are told whenever that order changes;
 *  - an app may name any account in the session, and the wallet signs with that
 *    one without changing the account in use;
 *  - authorizations are signed for whichever network they are for.
 *
 * Simplified: the user always shares every account they have, including ones
 * added later. Pages talk to it with `window.postMessage`, the way they do in
 * Firefox, which the connector chooses when no extension is reachable directly.
 */
import { NETWORKS } from "../networks.js";
import { Refusal, type StandIn } from "../stand-in.js";
import type { Voice, WalletAdapter } from "./adapter.js";

interface RpcRequest {
  id: number;
  method: string;
  params?: {
    requiredScopes?: object;
    optionalScopes?: object;
    scope?: string;
    request?: { method: string; params: Record<string, string> & { opts?: { address?: string } } };
  };
}

const MAIN_NETWORK = "stellar:pubnet";

/** What each signing method takes, and what it gives back. */
const SIGNING = {
  signMessage: ["message", "signedMessage"],
  signTransaction: ["xdr", "signedTxXdr"],
  signAuthEntry: ["authEntry", "signedAuthEntry"],
} as const;

const ERRORS = {
  refusedToConnect: { code: 4001, message: "User rejected the request." },
  notConnected: { code: 4100, message: "The requested account and/or method has not been authorized by the user." },
  otherNetwork: { code: 5100, message: "Requested scopes are not supported" },
  unknownAccount: { code: -32602, message: "No available account found for request." },
  unknownMethod: { code: -32601, message: "The method does not exist / is not available." },
  refusedToSign: { code: -4, message: "The user rejected this request." },
  unreadable: { code: -3, message: "Request is invalid. Please check the details and try again." },
};

class RpcError extends Error {
  constructor(readonly kind: keyof typeof ERRORS) {
    super(ERRORS[kind].message);
  }
}

const CHANNEL = "metamask-multichain-provider";

const toPage = (data: object) => ({ target: "metamask-inpage", data: { name: CHANNEL, data } });

function speakFor(wallet: StandIn): Voice {
  const connected = new Set<string>();

  const session = (origin: string) => ({
    sessionScopes: connected.has(origin)
      ? {
          [MAIN_NETWORK]: {
            accounts: wallet.addresses.map((address) => `${MAIN_NETWORK}:${address}`),
            methods: Object.keys(SIGNING),
            notifications: [],
          },
        }
      : {},
  });

  async function connect({ requiredScopes, optionalScopes }: NonNullable<RpcRequest["params"]>, origin: string) {
    if (!(MAIN_NETWORK in { ...requiredScopes, ...optionalScopes })) throw new RpcError("otherNetwork");
    await wallet.connect(origin).catch(() => {
      throw new RpcError("refusedToConnect");
    });
    connected.add(origin);
    return session(origin);
  }

  async function sign({ scope, request }: NonNullable<RpcRequest["params"]>, origin: string) {
    if (!connected.has(origin) || scope !== MAIN_NETWORK || !request || !(request.method in SIGNING)) {
      throw new RpcError("notConnected");
    }
    const method = request.method as keyof typeof SIGNING;
    const [given, returned] = SIGNING[method];
    const account = request.params.opts?.address ?? wallet.address;
    if (!wallet.addresses.includes(account)) throw new RpcError("unknownAccount");
    try {
      const { data, signer } = await wallet[method](origin, {
        payload: request.params[given] ?? "",
        networkPassphrase: NETWORKS.mainnet.passphrase,
        account,
        anyNetwork: true,
      });
      return { [returned]: data, signerAddress: signer };
    } catch (error) {
      const reason = error instanceof Refusal ? ERRORS.refusedToSign : ERRORS.unreadable;
      return { [returned]: "", signerAddress: account, error: reason };
    }
  }

  async function respond({ method, params = {} }: RpcRequest, origin: string): Promise<unknown> {
    switch (method) {
      case "wallet_getSession":
        return session(origin);
      case "wallet_createSession":
        return connect(params, origin);
      case "wallet_invokeMethod":
        return sign(params, origin);
      case "wallet_revokeSession":
        connected.delete(origin);
        wallet.disconnect(origin);
        return true;
      default:
        throw new RpcError("unknownMethod");
    }
  }

  return {
    async answer(request, origin) {
      const { id } = request as RpcRequest;
      try {
        return toPage({ id, jsonrpc: "2.0", result: await respond(request as RpcRequest, origin) });
      } catch (error) {
        if (!(error instanceof RpcError)) throw error;
        return toPage({ id, jsonrpc: "2.0", error: ERRORS[error.kind] });
      }
    },
    announceSwitch: (origin) =>
      connected.has(origin) ? toPage({ method: "wallet_sessionChanged", params: session(origin) }) : undefined,
  };
}

const NEVER_GETS_THERE = "MetaMask can’t sign for Stellar’s test network, so its users never get this far.";

export const metamask: WalletAdapter = {
  name: "MetaMask",
  refusal: ERRORS.refusedToConnect.message,
  networks: ["mainnet"],
  notPlayed: { 1: NEVER_GETS_THERE, 3: NEVER_GETS_THERE, 5: NEVER_GETS_THERE, 6: NEVER_GETS_THERE, 7: NEVER_GETS_THERE },
  speakFor,
  page: (bridge) => {
    const ask = (window as unknown as Record<string, (request: unknown) => Promise<object | undefined>>)[bridge]!;

    // How apps find out that MetaMask is installed.
    const detail = Object.freeze({
      info: { uuid: "0b6f2f1e-6f0c-4c1e-9a57-0d1f5f0e7a11", name: "MetaMask", icon: "data:image/svg+xml,", rdns: "io.metamask" },
      provider: { isMetaMask: true },
    });
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail }));
    window.addEventListener("eip6963:requestProvider", announce);
    announce();

    window.addEventListener("message", async (event) => {
      const { target, data } = event.data ?? {};
      if (event.source !== window || target !== "metamask-contentscript") return;
      if (data?.name !== "metamask-multichain-provider") return;
      window.postMessage(await ask(data.data), window.location.origin);
    });
  },
};
