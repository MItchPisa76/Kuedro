// The times of the real players (src/play-times.ts).
import test from "node:test";
import assert from "node:assert/strict";
globalThis.location ??= { search: "" };
const { paces } = await import("../js/play-times.js");

test("seconds for each piece, the median of the games of a figure", () => {
  const p = paces([["cube", 10, 80, 4], ["cube", 1, 80, 2], ["cube", 5, 80, 5]]); // band 80: 1024 seconds
  assert.equal(p.get("cube"), 1024 / 5);
});

test("a figure with fewer than 10 games is not judged", () => {
  assert.equal(paces([["cube", 3, 40, 9]]).size, 0);
  assert.equal(paces([["cube", 3, 40, 9], ["cube", 4, 40, 1]]).size, 1);
});
