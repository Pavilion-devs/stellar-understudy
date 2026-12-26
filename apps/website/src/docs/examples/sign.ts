import { getAddress, getNetworkDetails, signTransaction } from "@stellar/varial-sdk";

export async function sign(xdr: string, networkPassphrase: string, address: string) {
  const network = await getNetworkDetails();
  if (network.networkPassphrase !== networkPassphrase) {
    throw new Error("Your wallet is on another network. Switch it, then try again.");
  }

  const wallet = await getAddress();
  if (wallet.address !== address) {
    throw new Error("You switched account. Connect again to use it.");
  }

  const answer = await signTransaction(xdr, { networkPassphrase, address });
  if (answer.error) throw new Error("You declined in your wallet. Nothing was signed.");
  return answer.signedTxXdr;
}
