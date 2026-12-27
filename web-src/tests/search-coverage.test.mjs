// The colour of the table's name in the menu of the figures (src/search-coverage.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { SEARCH_VERSION } from "../js/cover-search.js";
import { encodeFigure } from "../js/figures.js";

globalThis.location ??= { search: "?db=off" };
const { coverageOf, percent } = await import("../js/search-coverage.js");

const cells = [[0, 0, 0], [1, 0, 0]], code = encodeFigure(cells);
const unity = { name: "Cube", ids: [1, 2], cells, solutions: 0, solution: null, level: 0 }, made = { ...unity, name: "mia-" + code, ids: undefined, custom: true };
const search = (s) => ({ version: SEARCH_VERSION, finished: true, found: 100, share: 1, ...s });
const of = (goal, origin, s, count = { total: 100, answered: true }) =>
  coverageOf(goal, origin, count, { goalsNT: s === null ? null : new Map(s ? [[code, search(s)]] : []), figures: null });

test("goalsNT: the search of the figure", () => {
  assert.equal(of(made, "goalsNT", {}).is, "done");
  assert.deepEqual([of(made, "goalsNT", { finished: false, share: 0.4 }).is, of(made, "goalsNT", { finished: false, share: 0.4 }).share], ["open", 0.4]);
  assert.equal(of(made, "goalsNT", undefined).is, "open");
  assert.equal(of(made, "goalsNT", { version: SEARCH_VERSION - 1 }).is, "open");
  assert.equal(of(made, "goalsNT", null).is, "error");
});

test("goals: its number against that of the search of the same shape", () => {
  assert.equal(of(unity, "goals", {}).is, "done");
  assert.equal(of(unity, "goals", {}, { total: 25, answered: true }).share, 0.25);
  assert.equal(of(unity, "goals", { finished: false }).share, undefined);
  assert.equal(of(unity, "goals", null).is, "open", "the numbers came, only the searches cannot be read");
  assert.equal(of(unity, "goals", null, { total: 100, answered: false }).is, "error");
});

test("the other cards", () => {
  assert.equal(of(made, "figures", {}).is, "error", "its table was not read");
  assert.equal(of(made, "browser", {}).is, "none");
  assert.equal(of(unity, "file", {}).is, "none");
  assert.equal(coverageOf(unity, "goals", { total: 1, answered: true }, null).is, "waiting");
});

test("never 100% before the end", () => assert.equal(percent(0.99999), "99,9%"));
