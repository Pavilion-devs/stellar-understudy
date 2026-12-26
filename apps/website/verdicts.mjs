// Copies what the newest graded run of the guestbooks said into the page. Run `npm run demo` first.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const runs = new URL("../guestbook/.understudy/runs/", import.meta.url);
const newest = readdirSync(runs).sort().findLast((id) => JSON.parse(readFileSync(new URL(`${id}/run.json`, runs))).played.length === 42);
const { date, played } = JSON.parse(readFileSync(new URL(`${newest}/run.json`, runs), "utf8"));

const ABOUT_ERRORS = /didn’t crash|error it doesn’t handle/;

/** The most telling checks: what went wrong, or why it passed. Whether it crashed comes last. */
function reasons({ status, checks }) {
  const shown = checks.filter(({ grade }) => grade === (status === "pass" ? "pass" : "fail"));
  const telling = shown.filter(({ text }) => !ABOUT_ERRORS.test(text));
  const chosen = telling.length ? telling.slice(0, 1) : checks.filter(({ grade }) => grade !== "pass");
  return chosen.map(({ text }) => text.replace(/ Is that clear enough\?$/, "").replace(/(doesn’t handle): “.*”$/s, "$1."));
}

const verdicts = { date, careless: {}, careful: {} };
for (const result of played.filter(({ wallet }) => wallet === "Freighter")) {
  verdicts[result.app.startsWith("Careless") ? "careless" : "careful"][result.number] = { status: result.status, reasons: reasons(result) };
}
writeFileSync(new URL("src/verdicts.json", import.meta.url), `${JSON.stringify(verdicts, null, 2)}\n`);
