// How a run that the dashboard started reports back while it is still going: one line of JSON at a time.
import type { Billing, Status } from "../rehearsal/result.js";

/** Holds the project's folder when the dashboard is listening. */
export const LIVE = "UNDERSTUDY_LIVE";
const MARK = "understudy> ";

export type News =
  /** Every situation that is about to be played, or that could be. */
  | { is: "begin"; situations: Billing[] }
  | { is: "playing"; situation: Billing }
  | { is: "played"; situation: Billing; status: Status }
  /** Something that stops the whole run, such as an app that won't start. */
  | { is: "trouble"; message: string };

export const tell = (news: News) => process.stdout.write(`${MARK}${JSON.stringify(news)}\n`);

export function hear(line: string): News | undefined {
  return line.startsWith(MARK) ? (JSON.parse(line.slice(MARK.length)) as News) : undefined;
}
