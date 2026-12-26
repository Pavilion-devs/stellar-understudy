// Things an app asks a wallet to sign.
import { Account, Address, Asset, Keypair, Operation, StrKey, TransactionBuilder, hash, xdr } from "@stellar/stellar-sdk";

export function payment(from: string, networkPassphrase: string): string {
  return new TransactionBuilder(new Account(from, "0"), { fee: "100", networkPassphrase })
    .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), asset: Asset.native(), amount: "1" }))
    .setTimeout(60)
    .build()
    .toXdr();
}

/** What a contract app asks the wallet to sign when it needs only an authorization. */
export function authorization(networkPassphrase: string): string {
  const call = new xdr.InvokeContractArgs({
    contractAddress: new Address(StrKey.encodeContract(Buffer.alloc(32))).toScAddress(),
    functionName: "sign",
    args: [],
  });
  return xdr.HashIdPreimage.envelopeTypeSorobanAuthorization(
    new xdr.HashIdPreimageSorobanAuthorization({
      networkId: hash(Buffer.from(networkPassphrase)),
      nonce: 1n,
      signatureExpirationLedger: 1,
      invocation: new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call),
        subInvocations: [],
      }),
    }),
  ).toXdr("base64");
}
