import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Game, partialProblem } from "../js/game.js";
import { LEVEL } from "../js/level-data.js";
import { CoverSearch } from "../js/cover-search.js";
import { addTally, createCounter, noTally } from "../js/solution-tally.js";

const goals = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));

/** The solutions of a figure as texts, `most` at least if there are. */
function solutionsOf(goal, most = Infinity) {
  const game = new Game(LEVEL, { ...goal, solution: null }), { rows, ncol, meta } = partialProblem(game, []), texts = [];
  const name = (r) => (game.pieces[meta[r].pi].isJolly ? "J" : game.pieces[meta[r].pi].name);
  const search = new CoverSearch(rows, ncol);
  for (const prefix of search.plan()) {
    if (texts.length >= most) break;
    search.run({ prefix, at: null, pause: () => texts.length >= most, onSolution: (path) => {
      const letters = [];
      for (const r of path) for (const c of rows[r]) if (c < 64) letters[c] = name(r);
      texts.push(letters.join(""));
    } });
  }
  return { cells: game.targetCells, texts };
}

test("all the solutions of a figure: the jolly swapped with a piece like it makes doubles, symmetric pieces do not", () => {
  const { cells, texts } = solutionsOf(goals.find((g) => g.name === "RockHorns"));
  assert.equal(new Set(texts).size, 162, "no solution twice");
  const count = createCounter(cells), a = noTally(), b = noTally();
  texts.forEach((t, i) => count(t, i % 3 ? a : b)); // two computers
  addTally(a, b);
  assert.deepEqual(a, { found: 162, twins: 142, different: 91, shapes: 91 });
});

test("a symmetric figure: a solution with its jolly swapped, and turned in every way, is one", () => {
  const { cells, texts } = solutionsOf(goals.find((g) => g.name === "Cube4x4x4"), 200);
  const at = new Map(cells.map((c, i) => [c.join(), i])), ends = Math.min(...cells.flat()) + Math.max(...cells.flat());
  const moved = (text, f) => { const t = []; cells.forEach((c, i) => { t[at.get(f(c).join())] = text[i]; }); return t.join(""); };
  /** the distances between its cubes: enough to tell a piece */
  const looks = (text, n) => {
    const its = cells.filter((_, i) => text[i] === n);
    return its.flatMap((a) => its.map((b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0))).sort().join();
  };
  const twinOf = (t) => [..."TUVWZNPLXFY"].find((n) => looks(t, n) === looks(t, "J"));
  const one = texts.find(twinOf), twin = twinOf(one);
  const all = new Set([one, [...one].map((n) => (n === "J" ? twin : n === twin ? "J" : n)).join("")]);
  for (const t of all) { all.add(moved(t, ([x, y, z]) => [x, ends - z, y])); all.add(moved(t, ([x, y, z]) => [ends - y, x, z])); }
  const tally = noTally(), count = createCounter(cells);
  for (const t of all) count(t, tally);
  assert.deepEqual(tally, { found: 48, twins: 48, different: 24, shapes: 1 });
});
