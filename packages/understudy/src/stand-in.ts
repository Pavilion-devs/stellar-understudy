import { FeeBumpTransaction, Keypair, TransactionBuilder, hash, xdr } from "@stellar/stellar-sdk";
import { NETWORKS, fundOnTestnet, type Network, type NetworkName } from "./networks.js";

/** One thing the app asked the wallet to do, and how the wallet answered. */
export interface WalletCall {
  method: "connect" | "signTransaction" | "signAuthEntry" | "signMessage" | "disconnect";
  origin: string;
  /** `pending` until the user answers, which may be never. */
  outcome: "pending" | "approved" | "refused";
  /** The account the app asked to use. */
  account?: string;
  /** The passphrase of the network the app asked to sign for. */
  networkPassphrase?: string;
  /** Set once a transaction is signed, so a test can look it up on the network. */
  transactionHash?: string;
  /** Why the wallet refused, for the test's author. The app never sees this. */
  reason?: string;
}

/** The two questions a wallet puts to its user. `sign` covers everything that needs a signature. */
export type Question = "connect" | "sign";

/** The wallet said no. Each adapter turns this into its own wallet's wording. */
export class Refusal extends Error {
  override name = "Refusal";
}

export interface StandInOptions {
  /** The network the wallet is set to. Default: `testnet`. */
  network?: NetworkName;
  /** Use this test account instead of a fresh random one. */
  secret?: string;
}

/** What an app sends along when it wants something signed. */
export interface SignRequest {
  /** The base64 transaction or authorization, or the text of a message. */
  payload: string;
  networkPassphrase: string;
  /** The account the app wants to sign with, when it names one. */
  account?: string | undefined;
  /** The wallet signs without comparing this network with its own. */
  anyNetwork?: boolean;
}

export interface Signed {
  /** Base64. */
  data: string;
  /** The address of the account that signed. */
  signer: string;
}

type Habit = "approve" | "refuse" | "ignore";

interface Waiting {
  question: Question;
  answer: (approved: boolean) => void;
}

const MESSAGE_PREFIX = "Stellar Signed Message:\n"; // SEP-53

/**
 * The part every stand-in wallet shares: its accounts, its network, its user's
 * mood, and a record of what it was asked to do.
 *
 * It says yes to everything until told otherwise with `refuse` or `ignore`.
 * It runs in the test process, so the web page never sees a secret key.
 */
export class StandIn {
  readonly calls: WalletCall[] = [];
  /** Called when the user changes account, for wallets that tell the page about it. */
  onSwitch: (() => void) | undefined;
  /** Called when the wallet should forget which sites it is connected to. */
  onForget: (() => void) | undefined;
  /** The one in use comes first, then the others, last used first. */
  #accounts: [Keypair, ...Keypair[]];
  #network: NetworkName;
  readonly #networks: readonly NetworkName[];
  readonly #habits: Record<Question, Habit> = { connect: "approve", sign: "approve" };
  #waiting: Waiting[] = [];

  /** `networks` are the ones this wallet can be set to, the usual one first. */
  constructor(options: StandInOptions = {}, networks: readonly [NetworkName, ...NetworkName[]] = ["testnet", "mainnet"]) {
    this.#accounts = [options.secret ? Keypair.fromSecret(options.secret) : Keypair.random()];
    this.#networks = networks;
    this.#network = networks[0];
    if (options.network) this.switchNetwork(options.network);
  }

  /** The account the wallet is currently using. */
  get address(): string {
    return this.#accounts[0].publicKey();
  }

  /** Every account in the wallet, last used first. */
  get addresses(): string[] {
    return this.#accounts.map((account) => account.publicKey());
  }

  get network(): Network {
    return NETWORKS[this.#network];
  }

  /** The networks this wallet can be set to. */
  get networks(): readonly NetworkName[] {
    return this.#networks;
  }

  /** The questions its user has not answered yet, oldest first. */
  get waiting(): Question[] {
    return this.#waiting.map(({ question }) => question);
  }

  /** Give the current account test XLM. Until this is called, it does not exist on the network. */
  async fund(): Promise<void> {
    await fundOnTestnet(this.address);
  }

  // --- What the person holding the wallet does ---

  /** Say yes from now on, including to anything still waiting for an answer. */
  approve(question: Question): void {
    this.#decide(question, "approve");
  }

  /** Say no from now on, including to anything still waiting for an answer. */
  refuse(question: Question): void {
    this.#decide(question, "refuse");
  }

  /** Leave requests unanswered, as when the user never looks at the wallet's window. */
  ignore(question: Question): void {
    this.#decide(question, "ignore");
  }

  /**
   * Change to another account and return its address. Give the address of an
   * earlier account, the secret of a new one, or nothing for a fresh one.
   */
  switchAccount(account?: string): string {
    const next = this.#find(account) ?? (account ? Keypair.fromSecret(account) : Keypair.random());
    this.#accounts = [next, ...this.#accounts.filter((each) => each.publicKey() !== next.publicKey())];
    this.onSwitch?.();
    return this.address;
  }

  /** Clear the wallet's list of connected sites, so that every app has to connect again. */
  forgetSites(): void {
    this.onForget?.();
  }

  switchNetwork(network: NetworkName): void {
    if (!this.#networks.includes(network)) {
      throw new Error(`This wallet can’t be set to ${NETWORKS[network].label}.`);
    }
    this.#network = network;
  }

  // --- What the app asks for, through a wallet adapter ---

  /** Returns the address the user shares. */
  async connect(origin: string): Promise<string> {
    return this.#answer(this.#record({ method: "connect", origin }), "connect", () => this.address);
  }

  disconnect(origin: string): void {
    this.#record({ method: "disconnect", origin }).outcome = "approved";
  }

  async signTransaction(origin: string, request: SignRequest): Promise<Signed> {
    const call = this.#recordSigning("signTransaction", origin, request);
    const transaction = this.#read(call, () => TransactionBuilder.fromXdr(request.payload, request.networkPassphrase));
    call.account ??= (transaction instanceof FeeBumpTransaction ? transaction.innerTransaction : transaction).source;
    return this.#sign(call, request, (signer) => {
      this.#requireTestNetwork(request.networkPassphrase);
      transaction.sign(signer);
      call.transactionHash = Buffer.from(transaction.hash()).toString("hex");
      return transaction.toXdr();
    });
  }

  /** Sign a contract authorization, given its preimage. */
  async signAuthEntry(origin: string, request: SignRequest): Promise<Signed> {
    const call = this.#recordSigning("signAuthEntry", origin, request);
    // The authorization says which network it is for. Trust that over what the app claims.
    const networkPassphrase = this.#read(call, () => networkOf(request.payload)) ?? request.networkPassphrase;
    call.networkPassphrase = networkPassphrase;
    return this.#sign(call, { ...request, networkPassphrase }, (signer) => {
      this.#requireTestNetwork(networkPassphrase);
      return signHash(signer, Buffer.from(request.payload, "base64"));
    });
  }

  /** Sign a plain text message the way SEP-53 describes. It moves no money, so any network will do. */
  async signMessage(origin: string, request: SignRequest): Promise<Signed> {
    const call = this.#recordSigning("signMessage", origin, request);
    return this.#sign(call, request, (signer) => signHash(signer, Buffer.from(MESSAGE_PREFIX + request.payload, "utf8")));
  }

  #find(address?: string): Keypair | undefined {
    return this.#accounts.find((account) => account.publicKey() === address);
  }

  #record(call: Omit<WalletCall, "outcome">): WalletCall {
    const recorded: WalletCall = { ...call, outcome: "pending" };
    this.calls.push(recorded);
    return recorded;
  }

  #recordSigning(method: WalletCall["method"], origin: string, request: SignRequest): WalletCall {
    const { networkPassphrase, account } = request;
    return this.#record({ method, origin, networkPassphrase, ...(account && { account }) });
  }

  /** Read what the app sent. If it is unreadable the wallet fails without asking its user. */
  #read<T>(call: WalletCall, read: () => T): T {
    try {
      return read();
    } catch (error) {
      throw refused(call, error);
    }
  }

  #sign(call: WalletCall, request: SignRequest, sign: (signer: Keypair) => string): Promise<Signed> {
    return this.#answer(call, "sign", () => {
      if (!request.anyNetwork) this.#requireOwnNetwork(request.networkPassphrase);
      const signer = this.#find(request.account) ?? this.#accounts[0];
      return { data: sign(signer), signer: signer.publicKey() };
    });
  }

  /** Put a question to the user, wait for the answer, and record how it ended. */
  async #answer<T>(call: WalletCall, question: Question, action: () => T): Promise<T> {
    try {
      if (!(await this.#ask(question))) throw new Refusal("The user said no.");
      const result = action();
      call.outcome = "approved";
      return result;
    } catch (error) {
      throw refused(call, error);
    }
  }

  async #ask(question: Question): Promise<boolean> {
    const habit = this.#habits[question];
    if (habit !== "ignore") return habit === "approve";
    return new Promise((answer) => this.#waiting.push({ question, answer }));
  }

  #decide(question: Question, habit: Habit): void {
    this.#habits[question] = habit;
    if (habit === "ignore") return;
    const settled = this.#waiting.filter((waiting) => waiting.question === question);
    this.#waiting = this.#waiting.filter((waiting) => waiting.question !== question);
    for (const { answer } of settled) answer(habit === "approve");
  }

  /** A stand-in holds throwaway keys, so it must never sign for real money. */
  #requireTestNetwork(passphrase: string): void {
    if (passphrase !== NETWORKS.testnet.passphrase) {
      throw new Refusal(`Understudy only signs for the test network, not "${passphrase}".`);
    }
  }

  #requireOwnNetwork(passphrase: string): void {
    if (passphrase === this.network.passphrase) return;
    const asked = Object.values(NETWORKS).find((network) => network.passphrase === passphrase)?.label ?? `"${passphrase}"`;
    throw new Refusal(`The wallet is set to ${this.network.label}, but the app asked it to sign for ${asked}.`);
  }
}

function refused(call: WalletCall, error: unknown): unknown {
  call.outcome = "refused";
  call.reason = error instanceof Error ? error.message : String(error);
  return error;
}

/** The passphrase of the network a base64 authorization preimage is bound to, if we know it. */
function networkOf(preimage: string): string | undefined {
  const { type, value } = xdr.HashIdPreimage.fromXdr(preimage, "base64");
  if (!type.startsWith("envelopeTypeSorobanAuthorization") || !("networkId" in value)) {
    throw new Error("This is not a contract authorization.");
  }
  const id = Buffer.from(value.networkId.value);
  return Object.values(NETWORKS).find(({ passphrase }) => id.equals(hash(Buffer.from(passphrase))))?.passphrase;
}

function signHash(signer: Keypair, payload: Uint8Array): string {
  return Buffer.from(signer.sign(hash(payload))).toString("base64");
}
