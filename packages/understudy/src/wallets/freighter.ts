/**
 * Freighter, renamed Varial in October 2026. Both names use the same messages.
 *
 * Copied behaviour, read from the wallet's source at
 * github.com/stellar/freighter commit 5a67fd8:
 *  - replies carry `messagedId`, with that spelling;
 *  - the address is an empty string until the site has been given access;
 *  - a refusal is sent twice, as `apiError` for current libraries and as a plain
 *    `error` string for old ones;
 *  - requests it does not recognise get no reply at all;
 *  - access is remembered per account and per network, so after a switch the
 *    address is an empty string again;
 *  - asked to sign for a network it is not set to, it shows its user a warning
 *    and then tells the app the user refused;
 *  - if the app names another of the user's accounts, it changes to that account
 *    and signs with it.
 */
import { NETWORKS } from "../networks.js";
import { Refusal, type SignRequest, type Signed, type StandIn } from "../stand-in.js";
import type { Reply, Voice, WalletAdapter } from "./adapter.js";

interface FreighterRequest {
  type: string;
  transactionXdr?: string;
  entryXdr?: string;
  blob?: string;
  networkPassphrase?: string;
  accountToSign?: string;
}

const DECLINED = { code: -4, message: "The user rejected this request." };
const INTERNAL = {
  code: -1,
  message:
    "The wallet encountered an internal error. Please try again or contact the wallet if the problem persists.",
};

const failure = (error: { code: number; message: string }) => ({ apiError: error, error: error.message });

function speakFor(wallet: StandIn): Voice {
  const granted = new Set<string>();
  const access = (origin: string, address = wallet.address) => `${origin} ${address} ${wallet.network.code}`;
  const isAllowed = (origin: string) => granted.has(access(origin));
  const allow = async (origin: string) => {
    if (!isAllowed(origin)) granted.add(access(origin, await wallet.connect(origin)));
  };

  const toSign = (request: FreighterRequest, payload = "", assumed = wallet.network): SignRequest => ({
    payload,
    networkPassphrase: request.networkPassphrase || assumed.passphrase,
    account: request.accountToSign || undefined,
  });
  const signed = ({ data, signer }: Signed, field: string): Reply => {
    if (signer !== wallet.address) wallet.switchAccount(signer);
    return { [field]: data, signerAddress: signer };
  };

  async function respond(request: FreighterRequest, origin: string): Promise<Reply> {
    switch (request.type) {
      case "REQUEST_CONNECTION_STATUS":
        return { isConnected: true };
      case "REQUEST_ALLOWED_STATUS":
        return { isAllowed: isAllowed(origin) };
      case "SET_ALLOWED_STATUS":
        await allow(origin);
        return { isAllowed: true };
      case "REQUEST_ACCESS":
        await allow(origin);
        return { publicKey: wallet.address };
      case "REQUEST_PUBLIC_KEY":
        return { publicKey: isAllowed(origin) ? wallet.address : "" };
      case "REQUEST_USER_INFO":
        return { userInfo: { publicKey: isAllowed(origin) ? wallet.address : "" } };
      case "REQUEST_NETWORK":
        return { network: wallet.network.code };
      case "REQUEST_NETWORK_DETAILS":
        return {
          networkDetails: {
            network: wallet.network.code,
            networkName: wallet.network.label,
            networkUrl: wallet.network.horizonUrl,
            networkPassphrase: wallet.network.passphrase,
            sorobanRpcUrl: wallet.network.rpcUrl,
          },
        };
      case "SUBMIT_TRANSACTION": {
        // Like the real wallet: when the app names no network, assume the main one.
        const signing = toSign(request, request.transactionXdr, NETWORKS.mainnet);
        return signed(await wallet.signTransaction(origin, signing), "signedTransaction");
      }
      case "SUBMIT_AUTH_ENTRY":
        return signed(await wallet.signAuthEntry(origin, toSign(request, request.entryXdr)), "signedAuthEntry");
      case "SUBMIT_BLOB":
        return signed(await wallet.signMessage(origin, toSign(request, request.blob)), "signedBlob");
      case "DISCONNECT":
        granted.delete(access(origin));
        wallet.disconnect(origin);
        return {};
      default:
        return undefined;
    }
  }

  return {
    async answer(request, origin) {
      try {
        return await respond(request as FreighterRequest, origin);
      } catch (error) {
        return failure(error instanceof Refusal ? DECLINED : INTERNAL);
      }
    },
  };
}

export const freighter: WalletAdapter = {
  name: "Freighter",
  refusal: DECLINED.message,
  networks: ["testnet", "mainnet"],
  speakFor,
  page: (bridge) => {
    const ask = (window as unknown as Record<string, (request: unknown) => Promise<object | undefined>>)[bridge]!;
    window.addEventListener("message", async (event) => {
      if (event.source !== window || event.data?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return;
      const reply = await ask(event.data);
      if (!reply) return;
      window.postMessage(
        { source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: event.data.messageId, ...reply },
        window.location.origin,
      );
    });
  },
};
