// What past runs add up to: the numbers on the dashboard rest on this.
import { expect, test } from "@playwright/test";
import { changesIn, latestOf, type Played, type Run } from "../src/app/history.js";
import type { Status } from "../src/rehearsal/result.js";

const played = (number: number, status: Status, app = "Shop"): Played => ({ app, wallet: "Freighter", number, title: `Situation ${number}`, about: "", helps: "", status, checks: [], said: [] });
const run = (id: string, ...all: Played[]): Run => ({ id, date: id, played: all });
const outline = (all: Played[]) => all.map(({ number, status }) => [number, status]);

test("a run of one situation leaves the other results standing", () => {
  const latest = latestOf([run("2", played(1, "pass")), run("1", played(1, "fail"), played(2, "fail"))]);
  expect(latest.map(({ number, status, run }) => [number, status, run])).toEqual([[1, "pass", "2"], [2, "fail", "1"]]);
});

test("the same situation in two browsers counts as the worse one", () => {
  expect(outline(latestOf([run("1", played(1, "pass"), played(1, "fail")), run("0", played(1, "error"))]))).toEqual([[1, "fail"]]);
  expect(outline(latestOf([run("1", played(1, "fail"), played(1, "pass"))]))).toEqual([[1, "fail"]]);
});

test("a run is compared with everything before it, not only with the run before", () => {
  const runs = [run("3", played(1, "pass"), played(2, "look")), run("2", played(3, "pass")), run("1", played(1, "fail"), played(2, "pass"))];
  const { first, fixed, broken } = changesIn(runs, "3");
  expect(first).toBe(false);
  expect(outline(fixed)).toEqual([[1, "pass"]]);
  expect(outline(broken)).toEqual([[2, "look"]]);
});

test("situations nobody played before are neither fixed nor broken", () => {
  expect(changesIn([run("2", played(1, "fail", "Bank")), run("1", played(1, "pass"))], "2")).toEqual({ first: true, fixed: [], broken: [] });
});
