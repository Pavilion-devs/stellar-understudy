import { Networks } from "@stellar/stellar-sdk";

export type NetworkName = "testnet" | "mainnet";

export interface Network {
  /** The short code wallets report, such as `TESTNET`. */
  code: string;
  label: string;
  passphrase: string;
  horizonUrl: string;
  rpcUrl: string;
}

export const NETWORKS: Record<NetworkName, Network> = {
  testnet: {
    code: "TESTNET",
    label: "Test Net",
    passphrase: Networks.TESTNET,
    horizonUrl: "https://horizon-testnet.stellar.org",
    rpcUrl: "https://soroban-testnet.stellar.org",
  },
  mainnet: {
    code: "PUBLIC",
    label: "Main Net",
    passphrase: Networks.PUBLIC,
    horizonUrl: "https://horizon.stellar.org",
    rpcUrl: "https://mainnet.sorobanrpc.com",
  },
};

const FRIENDBOT_URL = "https://friendbot.stellar.org";

/** Ask the test network's free faucet to create and fund an account. It is often busy, so ask a few times. */
export async function fundOnTestnet(address: string): Promise<void> {
  const url = `${FRIENDBOT_URL}/?addr=${encodeURIComponent(address)}`;
  let problem = "";
  for (const wait of [0, 2_000, 5_000]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (response.ok) return;
      problem = `HTTP ${response.status}`;
      const worthAskingAgain = response.status === 429 || response.status >= 500;
      if (!worthAskingAgain) break;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }
  throw new Error(`The test network faucet could not fund ${address} (${problem}).`);
}
