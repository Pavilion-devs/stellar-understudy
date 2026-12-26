// The wallets this guestbook works with, each through its own maker's library.
import * as lobstr from "@lobstrco/signer-extension-api";
import { MetaMaskStellarAdapter } from "@metamask/connect-stellar";
import type { contract } from "@stellar/stellar-sdk";
import * as freighter from "@stellar/varial-sdk";

export interface Wallet {
  /** Ask the user to share an account. Throws if they refuse. */
  connect: () => Promise<string>;
  /** The account in use right now, without asking the user. Empty when they have to connect again. */
  account: () => Promise<string>;
  /** The passphrase of the wallet's network, or nothing if the wallet doesn't tell. */
  network: () => Promise<string | undefined>;
  signTransaction: contract.SignTransaction;
}

/** Freighter's and MetaMask's libraries return their errors. This throws them instead. */
function orThrow<T extends { error?: unknown }>(result: T): T {
  if (result.error) throw result.error;
  return result;
}

let adapter: MetaMaskStellarAdapter | undefined;
const metamask = () => (adapter ??= new MetaMaskStellarAdapter());

let lobstrAccount = "";

export const wallets: Record<string, Wallet> = {
  freighter: {
    connect: async () => orThrow(await freighter.requestAccess()).address,
    account: async () => orThrow(await freighter.getAddress()).address,
    network: async () => orThrow(await freighter.getNetworkDetails()).networkPassphrase,
    signTransaction: freighter.signTransaction,
  },
  metamask: {
    connect: async () => orThrow(await metamask().requestAccess()).address,
    account: async () => orThrow(await metamask().getAddress()).address,
    network: async () => orThrow(await metamask().getNetwork()).networkPassphrase,
    signTransaction: (xdr, options) => metamask().signTransaction(xdr, options),
  },
  lobstr: {
    connect: async () => (lobstrAccount = await lobstr.getPublicKey()),
    // LOBSTR signs with the account that was connected, whatever its user does later.
    account: async () => lobstrAccount,
    network: async () => undefined,
    signTransaction: async (xdr) => {
      try {
        return { signedTxXdr: await lobstr.signTransaction(xdr) };
      } catch (error) {
        const { message } = error as Error;
        // The other wallets use code -4 when their user refuses. LOBSTR only has a text.
        return { signedTxXdr: "", error: { code: message === "User declined access" ? -4 : -1, message } };
      }
    },
  },
};
