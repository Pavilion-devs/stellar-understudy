import type { Billing, Result } from "../rehearsal/result.js";

/** Everything the report knows about one situation, for one app and one wallet. */
export type Entry = Billing & Result & { /** A base64 PNG. */ screenshot?: string };

/** All that one app did with one wallet. */
export interface Performance {
  heading: string;
  note: string | undefined;
  played: Entry[];
  /** Situations that share a reason are told together. */
  skipped: { numbers: string; reason: string }[];
}

export function performances(entries: Entry[]): Performance[] {
  const groups = Map.groupBy(entries, ({ app, wallet }) => `${app} with ${wallet}`);
  return [...groups].map(([name, all]) => {
    const played = all.filter(({ status }) => status !== "skipped");
    const passed = played.filter(({ status }) => status === "pass").length;
    const skipped = Map.groupBy(
      all.filter(({ status }) => status === "skipped"),
      ({ reason = "" }) => reason,
    );
    return {
      heading: `${name}: ${played.length > 0 ? `${passed} of ${played.length} passed` : "not played"}`,
      note: all[0]!.note,
      played,
      skipped: [...skipped].map(([reason, each]) => ({ numbers: each.map(({ number }) => number).join(", "), reason })),
    };
  });
}
