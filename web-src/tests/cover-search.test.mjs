import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Game, countCovers, partialProblem } from "../js/game.js";
import { LEVEL } from "../js/level-data.js";
import { SEARCH_VERSION, pathOf, pathText } from "../js/cover-search.js";
import { normalise } from "../js/figures.js";
import { searchOf } from "../js/figure-search.js";
import { OTHERS, isJollys, jollyNamer, shapeOf } from "../js/jolly-shapes.js";

const goals = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));
const horns = normalise(goals.find((g) => g.name === "RockHorns").cells);
/** The solutions of the figure «Rock n' Roll» with any 5 cells left for the jolly, and those with a shape it has. */
const ALL = 256, JOLLYS = 162;
const sorted = (p) => p.slice().sort((a, b) => a - b).join();

test("a search in parts, stopped and gone on with elsewhere, finds every solution once", () => {
  const searches = [searchOf(horns).search, searchOf(horns).search], plan = searches[0].plan(), found = []; // two computers in turn
  let stops = 0;
  for (const prefix of plan)
    for (let at = null, last = -1; ;) {
      const end = searches[stops % 2].run({ prefix, at, onSolution: (p) => found.push(sorted(p)), pause: (nodes) => nodes >= 1024 });
      if (!end.at) break;
      assert.ok(end.share >= last && end.share < 1, "the share done only grows");
      last = end.share;
      at = pathOf(pathText(end.at));
      stops++;
    }
  assert.deepEqual([found.length, new Set(found).size], [ALL, ALL]);
  assert.ok(stops > 5, `stopped ${stops} times`);
  assert.ok(plan.length >= 200);
});

test("a search stopped at every solution goes on with the next, and none is lost", () => {
  const { search } = searchOf(horns), found = [];
  for (const prefix of search.plan())
    for (let at = null; ;) {
      const before = found.length, end = search.run({ prefix, at, onSolution: (p) => { found.push(sorted(p)); return true; }, pause: () => false });
      assert.ok(found.length - before <= 1, "one at a time");
      if (!end.at) break;
      at = end.at;
    }
  assert.deepEqual([found.length, new Set(found).size], [ALL, ALL]);
});

test("a part cut in smaller ones finds the same solutions, and its share adds up", () => {
  const { search } = searchOf(horns), found = [];
  let cuts = 0;
  const left = search.plan().map((prefix) => ({ prefix, at: null, weight: 1, share: 0 }));
  while (left.length) {
    const p = left.pop();
    const end = search.run({ prefix: p.prefix, at: p.at, onSolution: (s) => found.push(sorted(s)), pause: () => true });
    if (!end.at) continue;
    const split = search.split(p.prefix, end.at);
    if (!split) { left.push({ ...p, at: end.at }); continue; }
    cuts++;
    const done = 1 - split.weight * split.parts.length + split.weight * split.parts[0].share;
    assert.ok(done > -1e-9 && Math.abs(done - end.share) < 1e-9, `${done} is ${end.share}`);
    left.push(...split.parts.map((s) => ({ ...s, weight: p.weight * split.weight })));
  }
  assert.ok(cuts > 5, `${cuts} cuts`);
  assert.deepEqual([found.length, new Set(found).size], [ALL, ALL]);
});

test("the jolly last: the solutions are those of an exact cover with every shape of 5 cells", () => {
  const { search, rows, meta } = searchOf(horns), nameOf = jollyNamer(horns), by = {};
  search.run({ prefix: [], at: null, pause: () => false, onSolution: (path) => {
    const letters = Array(64).fill("J");
    for (const r of path) for (const c of rows[r]) if (c < 64) letters[c] = LEVEL.pieces[meta[r].pi].name;
    const name = nameOf(letters.join(""));
    by[name] = (by[name] ?? 0) + 1;
  } });
  const covers = (jollyForms) => { const { rows, ncol } = partialProblem(new Game({ ...LEVEL, jollyForms }, { name: "", cells: horns, solution: null }), []); return countCovers(rows, ncol).count; };
  const sum = (own) => Object.entries(by).reduce((n, [name, its]) => n + (isJollys(name) === own ? its : 0), 0);
  assert.deepEqual([sum(true), sum(false)], [covers(LEVEL.jollyForms), covers(OTHERS)]);
  assert.deepEqual([sum(true), sum(false)], [JOLLYS, ALL - JOLLYS]);
});

test("the shapes of the jolly and the others are all the ways to join 5 cells, once each", () => {
  let shapes = new Map([["", [[0, 0, 0]]]]);
  for (let n = 1; n < 5; n++) {
    const next = new Map();
    for (const cells of shapes.values())
      for (const c of cells) for (const axis of [0, 1, 2]) for (const d of [-1, 1]) {
        const more = c.map((v, i) => (i === axis ? v + d : v));
        if (!cells.some((o) => o.join() === more.join())) next.set(shapeOf([...cells, more]), [...cells, more]);
      }
    shapes = next;
  }
  const all = [...LEVEL.jollyForms, ...OTHERS];
  assert.deepEqual(all.map((f) => shapeOf(f.cells)).sort(), [...shapes.keys()].sort());
  assert.equal(new Set(all.map((f) => f.name)).size, all.length);
});

test("the order of the search is the one the server's positions were made with", () => {
  // if this changes, raise SEARCH_VERSION and write the new values here
  const plan = searchOf(horns).search.plan();
  assert.deepEqual([SEARCH_VERSION, plan.length, pathText(plan[0]), pathText(plan.at(-1))], [2, 484, "218.503.995.393.1461", "1256.995.1183.1461.831"]);
});
