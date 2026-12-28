// What the page /stats makes of a search (src/search-stats.ts), on a real SQLite and on a real search cut in pieces.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { serverAnswer } from "./sqlite-server.mjs";

globalThis.location ??= { search: "" }; // db.ts reads the address of the page
const { SEARCHES_SQL, byYield, growing, inOrder, inRichest, rangeAt, rangesSql, readRanges, readSearches, stations, stretches } = await import("../js/search-stats.js");
const { ticks } = await import("../js/charts.js");
const { pathText } = await import("../js/cover-search.js");
const { piecesOf, searchOf } = await import("../js/figure-search.js");
const { normalise } = await import("../js/figures.js");
const horns = normalise(JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8")).find((g) => g.name === "RockHorns").cells);

const range = (part, prefix, more = {}) => ({ part, prefix, share: 1, done: true, worker: "a", weight: 1, nodes: 10, found: 0, ms: 5, ...more });

test("the rows of the server, a name with an accent and a search without statistics too", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE goalsNT_stats (goal TEXT, version INTEGER, parts INTEGER, nodes INTEGER, finished INTEGER, found INTEGER, twins INTEGER, different INTEGER, shapes INTEGER, ms INTEGER, started INTEGER, updated INTEGER);
    CREATE TABLE goalsNT_part (goal TEXT, part INTEGER, prefix TEXT, share REAL, done INTEGER, worker TEXT, weight REAL, nodes INTEGER, found INTEGER, ms INTEGER);
    INSERT INTO goalsNT_stats VALUES ('Città 🤘', 2, 2, 30, 0, 4, 2, 3, 2, 50, 100, 200), ('Vecchia', 1, 1, 9, 1, NULL, NULL, NULL, NULL, NULL, 1, 2);
    INSERT INTO goalsNT_part VALUES ('Città 🤘', 0, '1.2', 0.5, 0, 'b', 1, 30, NULL, 50), ('Vecchia', 0, '7', 1, 1, 'c', 1, 9, 0, 0);`);
  const ask = (sql) => JSON.parse(Buffer.from(serverAnswer(db, sql), "base64").toString("latin1"));
  const [city, old] = readSearches(ask(SEARCHES_SQL));
  assert.deepEqual(city, { goal: "Città 🤘", version: 2, parts: 2, nodes: 30, finished: false, found: 4, twins: 2, different: 3, shapes: 2, ms: 50, started: 100, updated: 200 });
  assert.equal(old.found, null);
  assert.deepEqual(readRanges(ask(rangesSql(city.goal))), [range(0, "1.2", { share: 0.5, done: false, worker: "b", nodes: 30, ms: 50 })]);
});

test("the ranges cut later go back to their place on the way of the search", () => {
  const { search } = searchOf(horns), whole = [];
  search.run({ prefix: [], at: null, onSolution: (p) => whole.push(pathText(p)), pause: () => false });
  const plan = search.plan(), ranges = plan.map((p, i) => ({ ...range(i, pathText(p)), rows: p }));
  let next = ranges.length;
  // each range keeps its first solution and is cut there, as long as it can be
  for (const r of ranges) {
    const mine = whole.filter((w) => `${w}.`.startsWith(`${r.prefix}.`));
    r.gives = mine;
    const cut = mine.length > 1 && search.split(r.rows, mine[0].split(".").map(Number));
    if (!cut) continue;
    r.gives = [];
    for (const p of cut.parts) ranges.push({ ...range(next++, pathText(p.prefix)), rows: p.prefix });
  }
  assert.ok(next > plan.length + 5, `${next} ranges from ${plan.length}`);
  assert.deepEqual(inOrder(ranges.toReversed()).flatMap((r) => r.gives), whole);
});

test("the range at a point of the way, by combinations and by tries", () => {
  const list = [range(0, "1", { weight: 2, nodes: 0 }), range(1, "2", { nodes: 30 }), range(2, "3", { nodes: 10 })];
  assert.deepEqual([0, 0.49, 0.51, 0.76, 1].map((s) => rangeAt(list, "combinations", s)), [0, 0, 1, 2, 2]);
  assert.deepEqual([0, 0.7, 0.8, 1].map((s) => rangeAt(list, "tries", s)), [1, 1, 2, 2], "one without tries has no place there");
  assert.equal(rangeAt([], "tries", 0.5), -1);
});

test("the pieces of a range are in every solution of it", () => {
  const horn = searchOf(horns), whole = [];
  horn.search.run({ prefix: [], at: null, onSolution: (p) => whole.push(p), pause: () => false });
  const place = (p) => p.name + p.cells.join(" "), first = whole[0], pieces = piecesOf(horn, pathText(first.slice(0, 2)));
  assert.equal(pieces.length, 2);
  assert.ok(pieces.every((p) => p.cells.every((c) => horns.some((h) => h.join() === c.join()))));
  assert.deepEqual(pieces.map(place), first.slice(0, 2).map((row) => place(horn.piece(row))));
  assert.deepEqual(piecesOf(horn, ""), []);
  assert.equal(piecesOf(horn, "999999"), null);
});

test("the solutions along the way: spread on a long range, only where it was looked at", () => {
  const list = [range(0, "1", { found: 8, weight: 2 }), range(1, "2", { found: 3, share: 0.5, done: false }), range(2, "3", { nodes: 0, done: false, share: 0 })];
  const way = stretches(list, "combinations", 8);
  assert.deepEqual(way.map((s) => s.found), [2, 2, 2, 2, 3, 0, 0, 0]);
  assert.deepEqual(way.map((s) => s.explored), [1, 1, 1, 1, 1, 0, 0, 0]);
  assert.deepEqual(stretches(list, "tries", 2).map((s) => [s.found, s.nodes]), [[8, 10], [3, 10]]);
  assert.equal(growing(way)[3], 8 / 11);
  assert.equal(inRichest(way, 0.25), 5 / 11);
  // many small ranges: nothing is lost
  const many = Array.from({ length: 997 }, (_, i) => range(i, String(i), { found: i % 7, weight: 1 / (1 + (i % 5)) }));
  assert.ok(Math.abs(stretches(many, "combinations", 50).reduce((s, x) => s + x.found, 0) - many.reduce((s, r) => s + r.found, 0)) < 1e-6);
  assert.equal(stretches([range(0, "1", { weight: 0, found: 2 }), range(1, "1.4")], "combinations", 4)[0].found, 2, "what a range did before a cut has no length");
  assert.deepEqual(stretches([], "tries", 2).map((s) => s.found), [0, 0]);
});

test("the stations and the ranges by what they gave", () => {
  const list = [range(0, "1", { found: 12, ms: 5 }), range(1, "2", { worker: "b", ms: 9, found: 1 }), range(2, "3", { worker: "", done: false, ms: 50 }), range(3, "4", { found: 0 }), range(4, "5", { done: false, nodes: 0, worker: "c" })];
  assert.deepEqual(stations(list).map((s) => [s.name, s.ranges, s.ms, s.found]), [["a", 2, 10, 12], ["b", 1, 9, 1], ["", 1, 50, 0]]);
  assert.deepEqual(byYield(list).map((g) => [g.from, g.to, g.ranges]), [[0, 0, 1], [1, 9, 1], [10, 99, 1]]);
});

test("round numbers on the axis", () => {
  assert.deepEqual(ticks(54321), [0, 20000, 40000, 60000]);
  assert.deepEqual(ticks(1), [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(ticks(0), [0, 1]);
});
