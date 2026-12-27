// The solutions of the original database beside those of the searches (src/original-solutions.ts, page /stats).
import test from "node:test";
import assert from "node:assert/strict";

globalThis.location ??= { search: "?db=off" };
const { compareText, originalOf, readMadeCodes, readOriginals, searchOf } = await import("../js/original-solutions.js");

const hex = (text) => Buffer.from(text).toString("hex");
const originals = {
  figures: readOriginals([{ name: "Square8x8", hashSeeds: "[[[1,2],[3,4]]]", level: "0" }, { name: "Triangle", hashSeeds: "[[[1,2],[3,0]]]", level: "1" }], new Map([["Square8x8", 10]])),
  madeCodes: readMadeCodes([{ name: hex("Città"), hashSeeds: "[[[9,8],[7,6]]]", level: "9" }, { name: hex("Città (2)"), hashSeeds: "[[[1,2],[3,4]]]", level: "10" }, { name: hex("Onda"), hashSeeds: "[[[1,2,3]]]", level: "11" }]),
};
const search = (goal, found, finished) => ({ goal, found, finished });

test("a figure is the same by its shape, not by its name or the ids of its cells", () => {
  assert.deepEqual(originalOf(originals, "Città"), originals.figures[0]);
  assert.equal(originalOf(originals, "Onda"), undefined);
  assert.equal(originalOf(originals, "never seen"), undefined);
  assert.deepEqual(originals.figures.map((f) => f.total), [10, 0], "no solutions: the count has no row");
});

test("of more searches on the same shape, the finished one", () => {
  const all = [search("Città", 50, false), search("Città (2)", 40, true), search("Onda", 99, true)];
  assert.equal(searchOf(originals, originals.figures[0], all).goal, "Città (2)");
  assert.equal(searchOf(originals, originals.figures[0], all.slice(0, 1)).goal, "Città");
  assert.equal(searchOf(originals, originals.figures[1], all), undefined);
});

test("what is missing is told only when the search is finished", () => {
  assert.equal(compareText(368066, { found: 1286560, finished: true }), "ne mancano 918.494: ha il 28,6% di quelle trovate");
  assert.match(compareText(99999, { found: 100000, finished: true }), /99,9%/);
  assert.equal(compareText(10, { found: 10, finished: true }), "le stesse trovate dalla ricerca");
  assert.equal(compareText(12, { found: 10, finished: true }), "2 in più della ricerca");
  assert.equal(compareText(12, { found: 10, finished: false }), "ricerca non finita");
  assert.equal(compareText(12, { found: null, finished: true }), "la ricerca non dice quante sono");
  assert.equal(compareText(12), "ricerca mai fatta");
});
