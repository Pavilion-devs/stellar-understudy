import { Networks, contract, rpc } from "@stellar/stellar-sdk";
import deployment from "../../../deployments/testnet.json";

export interface Entry {
  visitor: string;
  message: string;
  ledger: number;
}

interface GuestbookContract {
  sign(args: { visitor: string; message: string }): Promise<contract.AssembledTransaction<contract.Result<number>>>;
  latest(args: { limit: number }): Promise<contract.AssembledTransaction<Entry[]>>;
}

const connection = {
  contractId: deployment.contractId,
  networkPassphrase: Networks.TESTNET,
  rpcUrl: "https://soroban-testnet.stellar.org",
};

/** The newest messages first. Reading needs no wallet. */
export async function latestEntries(limit = 10): Promise<Entry[]> {
  const book = await contract.Client.from<GuestbookContract>(connection);
  return (await book.latest({ limit })).result;
}

/** Write a message into the book, signed by the visitor's wallet. Returns the transaction hash. */
export async function signBook(
  visitor: string,
  message: string,
  signTransaction: contract.SignTransaction,
): Promise<string> {
  const book = await contract.Client.from<GuestbookContract>({ ...connection, publicKey: visitor, signTransaction });
  const sent = await (await book.sign({ visitor, message })).signAndSend();
  if (sent.getTransactionResponse?.status !== "SUCCESS") {
    throw new Error("Stellar did not accept the signature. Please try again.");
  }
  sent.result.unwrap();
  return sent.sendTransactionResponse!.hash;
}

/** An account exists on Stellar only once it holds some XLM. */
export async function accountExists(address: string): Promise<boolean> {
  try {
    await new rpc.Server(connection.rpcUrl).getAccount(address);
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Account not found")) return false;
    throw error;
  }
}
