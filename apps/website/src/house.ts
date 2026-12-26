/** The two guestbooks on the page: the first draft, and the one that is ready for real users. */
export type Version = "careless" | "careful";

/** How far a situation is. `closed`: Stellar's test network didn't answer. */
export type Step = "funding" | "connect" | "write" | "sign" | "answer" | "watch" | "done" | "closed";

/** What the page offers to the guestbooks that run in frames on it. */
export interface House {
  tell: (version: Version, step: Step) => void;
  /** Gives an account free test XLM, once. Says whether that worked. */
  fund: (address: string) => Promise<boolean>;
}

declare global {
  interface Window {
    house?: House;
  }
}
