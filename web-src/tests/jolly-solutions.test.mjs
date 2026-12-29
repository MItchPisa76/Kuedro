// The solutions by the shape of the jolly (src/jolly-solutions.ts, page /stats), on a real SQLite.
import test from "node:test";
import assert from "node:assert/strict";
import { searchDatabase } from "./sqlite-server.mjs";

globalThis.location ??= { search: "?db=off" };
const { FORMS, countsSql, readCounts, readSolutions, solutionsSql } = await import("../js/jolly-solutions.js");
const { MADE_SQL, readMade } = await import("../js/original-solutions.js");
const { shapeOf } = await import("../js/jolly-shapes.js");
const { LEVEL } = await import("../js/level-data.js");
const db = searchDatabase(), ask = (sql) => db.prepare(sql).all();

test("counted by shape, the most frequent first; those the jolly has not are apart", () => {
  const counts = readCounts(ask(countsSql("Città")));
  assert.deepEqual(counts.shapes, [{ name: "ML", count: 3 }, { name: "MP", count: 1 }]);
  assert.deepEqual([counts.total, counts.others.map((s) => s.count), counts.unnamed, counts.never.length], [4, [1], 1, FORMS.length - 2]);
  assert.equal(readCounts([{ shape: "", n: "2" }, { n: "3" }]).unnamed, 5, "an empty name or none");
  assert.deepEqual(readCounts(ask(countsSql("Onda"))), { shapes: [], never: FORMS, total: 0, others: [], unnamed: 0 });
});

test("the solutions of a shape in order, the jolly first and with that shape, after the ones known", () => {
  const figure = readMade(ask(MADE_SQL)).get("Città"), of = (after) => readSolutions(ask(solutionsSql("Città", "ML", after)), figure);
  const all = of(0), shape = shapeOf(LEVEL.jollyForms.find((f) => f.name === "ML").cells);
  assert.deepEqual(all.map((s) => s.id), [1, 3, 5]);
  for (const { pieces } of all) {
    assert.equal(pieces[0].name, "J");
    assert.equal(shapeOf(pieces[0].cells), shape);
    assert.equal(new Set(pieces.flatMap((p) => p.cells.map(String))).size, 64, "the 13 pieces fill the figure");
  }
  assert.deepEqual(of(3), all.slice(2));
});
