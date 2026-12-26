// Puts the guestbook contract on Stellar's test network and records where it lives.
//
// The deployer key is created here, funded by the test network's free faucet and
// then forgotten. The contract has no owner, so nobody needs that key again.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Keypair, Networks, Operation, TransactionBuilder, Address, rpc, scValToNative } from "@stellar/stellar-sdk";

const RPC_URL = process.env.STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org";
const WASM = new URL("../target/wasm32v1-none/release/guestbook.wasm", import.meta.url);
const OUT = new URL("../deployments/testnet.json", import.meta.url);

const server = new rpc.Server(RPC_URL);
const { passphrase } = await server.getNetwork();
if (passphrase !== Networks.TESTNET) {
  throw new Error(`Refusing to deploy: ${RPC_URL} is not the test network (${passphrase}).`);
}

const wasm = await readFile(WASM);
const wasmHash = createHash("sha256").update(wasm).digest();
const deployer = Keypair.random();
await server.fundAddress(deployer.publicKey());

async function submit(operation) {
  const account = await server.getAccount(deployer.publicKey());
  const draft = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: passphrase })
    .addOperation(operation)
    .setTimeout(60)
    .build();
  const tx = await server.prepareTransaction(draft);
  tx.sign(deployer);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") throw new Error(`Not accepted: ${sent.status} ${JSON.stringify(sent.errorResult ?? "")}`);
  const result = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (result.status !== "SUCCESS") throw new Error(`Transaction ${sent.hash} ended as ${result.status}`);
  return { hash: sent.hash, value: result.returnValue && scValToNative(result.returnValue) };
}

const upload = await submit(Operation.uploadContractWasm({ wasm }));
const create = await submit(
  Operation.createCustomContract({ address: Address.fromString(deployer.publicKey()), wasmHash }),
);

const record = {
  network: "testnet",
  contractId: create.value,
  wasmHash: wasmHash.toString("hex"),
  uploadTx: upload.hash,
  createTx: create.hash,
  deployedAt: new Date().toISOString(),
};
await mkdir(new URL(".", OUT), { recursive: true });
await writeFile(OUT, `${JSON.stringify(record, null, 2)}\n`);
console.log(record);
