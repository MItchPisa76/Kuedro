// The colour of the table's name in the menu of the figures (src/search-coverage.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { SEARCH_VERSION } from "../js/cover-search.js";
import { encodeFigure } from "../js/figures.js";

globalThis.location ??= { search: "?db=off" };
const { coverageOf, percent, stateText, tableStates, unityCount } = await import("../js/search-coverage.js");

const cells = [[0, 0, 0], [1, 0, 0]], code = encodeFigure(cells);
const unity = { name: "Cube", ids: [1, 2], cells, solutions: 0, solution: null, level: 0 }, made = { ...unity, name: "mia-" + code, ids: undefined, custom: true };
const search = (s) => ({ version: SEARCH_VERSION, state: "done", found: 100, share: 1, ...s });
const of = (goal, origin, s, count = { total: 100, answered: true }) =>
  coverageOf(goal, origin, count, { goalsNT: s === null ? null : new Map(s ? [[code, search(s)]] : []), figures: null });

test("goalsNT: the search of the figure", () => {
  assert.equal(of(made, "goalsNT", {}).is, "done");
  assert.deepEqual([of(made, "goalsNT", { state: "open", share: 0.4 }).is, of(made, "goalsNT", { state: "open", share: 0.4 }).share], ["open", 0.4]);
  assert.equal(of(made, "goalsNT", undefined).is, "open");
  assert.equal(of(made, "goalsNT", { version: SEARCH_VERSION - 1 }).is, "open");
  assert.equal(of(made, "goalsNT", null).is, "error");
});

test("goals: its number against that of the search of the same shape", () => {
  assert.equal(of(unity, "goals", {}).is, "done");
  assert.equal(of(unity, "goals", {}, { total: 25, answered: true }).share, 0.25);
  assert.equal(of(unity, "goals", { state: "open" }).share, undefined);
  assert.equal(of(unity, "goals", null).is, "open", "the numbers came, only the searches cannot be read");
  assert.equal(of(unity, "goals", null, { total: 100, answered: false }).is, "error");
});

test("the server's last check: under way, and gone wrong", () => {
  assert.deepEqual([of(made, "goalsNT", { state: "checking" }).is, of(made, "goalsNT", { state: "checking" }).brief], ["checking", "in riflessione"]);
  assert.deepEqual([of(made, "goalsNT", { state: "redo" }).is, of(made, "goalsNT", { state: "redo" }).brief], ["error", "da rifare"]);
  assert.equal(of(unity, "goals", { state: "checking" }).is, "open", "its number is not sure yet");
});

test("every table that has solutions of the figure, its own first", () => {
  const texts = (goal, origin, unityTotal, nt, first) => tableStates(goal, origin, { total: unityTotal, answered: true },
    { goalsNT: new Map(nt ? [[code, search(nt)]] : []), figures: first === null ? null : new Map(first ? [[code, search({ version: 1, ...first })]] : []) }).map(stateText);
  assert.deepEqual(texts(unity, "goals", 12345, { found: 50000, state: "open", share: 0.4 }, { found: 12 }), ["goals 12.345 · incompleto?", "goalsNT 50.000 · 40%", "figures 12"]);
  assert.deepEqual(texts(made, "goalsNT", 0, { found: 7 }, undefined), ["goalsNT 7"]);
  assert.deepEqual(texts(made, "goalsNT", 0, undefined, null), ["goalsNT 0 · incompleto?"], "a table that cannot be read is told only on its own figures");
  assert.deepEqual(texts(made, "browser", 0, { found: 7 }, undefined), ["browser", "goalsNT 7"]);
});

test("the number of the game's file is not one of the database", () => {
  assert.deepEqual(unityCount({ total: 9, origin: "file", answered: false }), { total: 0, answered: false });
  assert.deepEqual(unityCount({ total: 9, origin: "cache", answered: false }), { total: 9, answered: false });
  assert.deepEqual(unityCount(undefined), { total: 0, answered: false });
});

test("the other cards", () => {
  assert.equal(of(made, "figures", {}).is, "error", "its table was not read");
  assert.equal(of(made, "browser", {}).is, "none");
  assert.equal(of(unity, "file", {}).is, "none");
  assert.equal(coverageOf(unity, "goals", { total: 1, answered: true }, null).is, "waiting");
});

test("never 100% before the end", () => assert.equal(percent(0.99999), "99,9%"));
