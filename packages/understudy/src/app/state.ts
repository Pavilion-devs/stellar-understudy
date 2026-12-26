// What the dashboard's server tells its page. Only types, so both sides can share it.
import type { InHand } from "../rehearsal/by-hand.js";
import type { Billing, Status } from "../rehearsal/result.js";
import type { Run } from "./history.js";

/** Which situations to play. Whatever is left out means all of them. */
export interface Wanted {
  project?: string;
  app?: string;
  wallet?: string;
  number?: number;
}

export interface Project {
  id: string;
  name: string;
  folder: string;
  needs: Needs;
  /** Every situation its tests can play. Missing until Playwright has listed them. */
  situations?: Billing[];
  /** What stopped the last run or listing, in Playwright's own words. */
  trouble?: string;
  /** Newest first. */
  runs: Run[];
}

/** What a folder still lacks before anything can be played in it. */
export interface Needs {
  understudy: boolean;
  playwright: boolean;
  config: boolean;
  /** Our best guess at how its app starts and where it then is. */
  start: string;
  address: string;
}

export interface Busy {
  doing: "run" | "play";
  wanted: Wanted;
  total: number;
  playing: (Billing & { project: string })[];
  played: (Billing & { project: string; status: Status })[];
  /** The wallet, when a person is playing it. Missing until the app's window is open. */
  hand?: InHand;
}

export interface State {
  projects: Project[];
  busy?: Busy;
  /** A report card is only for reading: there is no server behind it. */
  readOnly?: boolean;
}
