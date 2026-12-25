// How many solutions a figure has and where the number comes from (src/solution-counts.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { SolutionCounts, countText } from "../js/solution-counts.js";

const goal = { name: "Cube", solutions: 100, cells: [], ids: [1], solution: null, level: 0 };
/** A database with these totals; db.down = true: every call fails. */
function setup(totals, kept = new Map()) {
  const db = { down: false, asked: 0 };
  const ask = (f) => async (...a) => { db.asked++; if (db.down) throw new Error("down"); return f(...a); };
  const counts = new SolutionCounts({
    total: ask((g) => totals[g.name] ?? 0),
    totals: ask(() => new Map(Object.entries(totals))),
    solution: ask(() => ({ X: [] })),
  }, { get: (k) => kept.get(k) ?? null, set: (k, v) => kept.set(k, v) }, () => 1e12);
  return { db, counts, kept };
}

test("the database wins over the file, and is asked once a visit", async () => {
  const { db, counts } = setup({ Cube: 7 });
  assert.deepEqual(counts.known(goal), { total: 100, origin: "file", answered: false });
  assert.deepEqual(await counts.count(goal), { total: 7, origin: "database", at: 1e12, answered: true });
  await counts.count(goal);
  assert.equal(db.asked, 1);
});

test("the last answer is the cache of the next visit, until the database answers again", async () => {
  const { counts, kept } = setup({ Cube: 7 });
  await counts.count(goal);
  const next = setup({ Cube: 8 }, kept);
  next.db.down = true;
  assert.equal((await next.counts.count(goal)).origin, "cache");
  next.db.down = false;
  assert.deepEqual(await next.counts.count(goal), { total: 8, origin: "database", at: 1e12, answered: true });
});

test("a figure the database does not have, or a database never reached: the file", async () => {
  const { counts } = setup({});
  assert.deepEqual(await counts.count(goal), { total: 100, origin: "file", answered: true });
  const off = setup({ Cube: 7 });
  off.db.down = true;
  assert.deepEqual(await off.counts.count(goal), { total: 100, origin: "file", answered: false });
});

test("a solution that does not come makes the number a cached one", async () => {
  const { db, counts } = setup({ Cube: 7 });
  await counts.count(goal);
  db.down = true;
  assert.equal(await counts.solution(goal, 3), null);
  assert.equal(counts.known(goal).origin, "cache");
});

test("the menu asks for all the figures together, not again within the hour", async () => {
  const { db, counts } = setup({ Cube: 7 });
  assert.equal(await counts.countAll([goal]), true);
  assert.equal(await counts.countAll([goal]), false);
  assert.equal(db.asked, 1);
  assert.equal(counts.known(goal).total, 7);
});

test("a broken cache is no cache", () => {
  assert.equal(setup({}, new Map([["kuedro.counts", "{oops"]])).counts.known(goal).origin, "file");
  assert.equal(setup({}, new Map([["kuedro.counts", '{"Cube":null}']])).counts.known(goal).origin, "file");
});

test("the words", () => {
  assert.equal(countText({ total: 676602, origin: "database", answered: true }), "Soluzioni esistenti: 676.602 · origine dati: database");
  assert.match(countText({ total: 4, origin: "cache", at: 1e12, answered: false }), /^Soluzioni esistenti: 4 · origine dati: cache \(letta dal database il /);
  assert.match(countText({ total: 0, origin: "file", answered: false }), /non ancora noto/);
});
