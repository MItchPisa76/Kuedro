import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Game, countCovers, partialProblem } from "../js/game.js";
import { LEVEL } from "../js/level-data.js";
import { CoverSearch, SEARCH_VERSION, pathOf, pathText } from "../js/cover-search.js";

const goals = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));
const horns = goals.find((g) => g.name === "RockHorns");
const problem = (goal) => partialProblem(new Game(LEVEL, { ...goal, solution: null }), []);

/** The whole search, each part stopped every `steps` steps, its position written and read back by a new search. */
function inParts({ rows, ncol }, steps) {
  const found = [], plan = new CoverSearch(rows, ncol).plan();
  let stops = 0;
  const searches = [new CoverSearch(rows, ncol), new CoverSearch(rows, ncol)]; // two computers in turn
  for (const prefix of plan)
    for (let at = null, last = -1; ;) {
      const end = searches[stops % 2].run({ prefix, at, onSolution: (p) => found.push(p.slice().sort((a, b) => a - b).join()), pause: (_, nodes) => nodes >= steps });
      if (!end.at) break;
      assert.ok(end.share >= last && end.share < 1, "the share done only grows");
      last = end.share;
      at = pathOf(pathText(end.at));
      stops++;
    }
  return { found, stops, plan };
}

test("a search in parts, stopped and gone on with elsewhere, finds every solution once", () => {
  const p = problem(horns);
  const { found, stops, plan } = inParts(p, 1024);
  assert.equal(found.length, 162);
  assert.equal(new Set(found).size, 162);
  assert.ok(stops > 5, `stopped ${stops} times`);
  assert.ok(plan.length >= 200);
});

test("a part cut in smaller ones finds the same solutions, and its share adds up", () => {
  const { rows, ncol } = problem(horns), search = new CoverSearch(rows, ncol), found = [];
  let cuts = 0;
  const left = search.plan().map((prefix) => ({ prefix, at: null, weight: 1, share: 0 }));
  while (left.length) {
    const p = left.pop();
    let steps = 0;
    const end = search.run({ prefix: p.prefix, at: p.at, onSolution: (s) => found.push(s.slice().sort((a, b) => a - b).join()), pause: () => ++steps > 0 });
    if (!end.at) continue;
    const split = search.split(p.prefix, end.at);
    if (!split) { left.push({ ...p, at: end.at }); continue; }
    cuts++;
    const done = 1 - split.weight * split.parts.length + split.weight * split.parts[0].share;
    assert.ok(done > -1e-9 && Math.abs(done - end.share) < 1e-9, `${done} is ${end.share}`);
    left.push(...split.parts.map((s) => ({ ...s, weight: p.weight * split.weight })));
  }
  assert.ok(cuts > 5, `${cuts} cuts`);
  assert.equal(found.length, 162);
  assert.equal(new Set(found).size, 162);
});

test("small and impossible searches", () => {
  const rows = [[0, 1], [2, 3], [0, 2], [1, 3], [0], [1, 2, 3]];
  assert.equal(inParts({ rows, ncol: 4 }, 1024).found.length, countCovers(rows, 4).count);
  assert.deepEqual(new CoverSearch([[0, 1]], 3).plan(), []);
});

test("the order of the search is the one the server's positions were made with", () => {
  // if this changes, raise SEARCH_VERSION and write the new values here
  const { rows, ncol } = problem(horns), plan = new CoverSearch(rows, ncol).plan();
  assert.deepEqual([SEARCH_VERSION, plan.length, pathText(plan[0]), pathText(plan.at(-1))], [1, 382, "218.995.393.503.44", "2355.1256.995.1183.1488"]);
});
