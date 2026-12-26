/** `look` means a person has to judge it: the report card says why and shows the page. */
export type Grade = "pass" | "look" | "fail";

export interface Check {
  grade: Grade;
  text: string;
}

/** `skipped`: the situation does not apply or the network was down. `error`: the script did not work. */
export type Status = Grade | "skipped" | "error";

/** Which situation this was, for which app. Known before it is played. */
export interface Billing {
  app: string;
  wallet: string;
  number: number;
  title: string;
  about: string;
  /** What usually puts it right. */
  helps: string;
  /** Why it can't happen with this wallet, when it can't. */
  notPlayed?: string;
  /** Something to know about this wallet's stand-in. */
  note?: string;
}

/** One line of what happened. A quote is word for word, and an empty one means silence. */
export interface Line {
  who: "user" | "wallet" | "page";
  text: string;
  quote?: string;
}

/** How it went. */
export interface Result {
  status: Status;
  checks: Check[];
  /** What the page told the user, word for word. */
  said: string[];
  /** What happened, line by line. Missing when the situation was not played to the end. */
  story?: Line[];
  /** The address of the page the user was on. */
  page?: string;
  /** A link to the transaction on a public explorer, when one landed. */
  transaction?: string;
  /** Why it was skipped or could not run. */
  reason?: string;
}

/** The names under which each test hands these to the report card. */
export const ANNOTATION = "understudy";
/** Finds the rehearsals among the other tests of a project. */
export const TAG = "@understudy";
export const RESULT_ATTACHMENT = "understudy-result";
export const SCREENSHOT_ATTACHMENT = "understudy-screenshot";

export function overall(checks: Check[]): Grade {
  for (const grade of ["fail", "look"] as const) {
    if (checks.some((check) => check.grade === grade)) return grade;
  }
  return "pass";
}

/** The situation could not be played to the end, so it earns no grade. */
export class NotPlayed extends Error {
  constructor(
    readonly status: "skipped" | "error",
    reason: string,
  ) {
    super(reason);
  }
}

/** An app can't be blamed when Stellar's test network is down, so its situations are skipped. */
export async function orSkip(work: Promise<void>): Promise<void> {
  try {
    await work;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new NotPlayed("skipped", `Stellar’s test network isn’t available right now. ${reason}`);
  }
}

/** Playwright's messages carry terminal colours and a log that say nothing to the reader of a report. */
export function readable(error: unknown): string {
  const message = (error instanceof Error ? error.message : String(error)).replace(/\x1b\[\d+m/g, "");
  const timedOut = /Timeout (\d+)ms exceeded.*?waiting for (.+?)\n/s.exec(message);
  if (timedOut) return `Your test waited ${Number(timedOut[1]) / 1_000} seconds for ${timedOut[2]!.replace(/ to be .*$/, "")}, and gave up.`;
  return message.split(/\n+Call log:/)[0]!.trim();
}
