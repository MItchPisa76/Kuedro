// How hard a figure is (src/difficulty.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEVELS, METHODS, levelOf, pointsBy, zonesOf } from "../js/difficulty.js";

const goals = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url)));
const of = Object.fromEntries(goals.map((g) => [g.name, zonesOf(g.cells)]));
const box = (a, b, c) => Array.from({ length: a * b * c }, (_, i) => [i % a, Math.floor(i / a) % b, Math.floor(i / a / b)]);

test("the flat figures of the game are easier than those with layers", () => {
  for (const flat of ["Square8x8", "Triangle", "RockHorns"])
    for (const solid of ["Cube4x4x4", "Pyramid2", "Prism3D6x6x2", "ThreeCubes"]) assert.ok(of[flat].points < of[solid].points, `${flat} < ${solid}`);
  assert.equal(of.Square8x8.flat, 1);
  assert.equal(of.Cube4x4x4.flat, 0);
});

test("zones that are a piece and hang by a thread are seen at once, and make the figure easier", () => {
  assert.deepEqual(of.RockHorns.seen, ["W", "P", "Jolly"]);
  assert.equal(LEVELS[levelOf(of.RockHorns.points)], "Facile");
  assert.deepEqual(of.Cube4x4x4.seen, []);
  // a row of 5 joined by one cube to a square of 7×7: pieces can fill the 49 cubes left, not 47
  const row = Array.from({ length: 5 }, (_, i) => [7 + i, 0, 0]), square = box(7, 7, 1);
  assert.equal(zonesOf([...square, ...row]).seen.length, 1);
  assert.deepEqual(zonesOf([...square.slice(0, 47), ...row]).seen, []);
});

test("the same figure turned or moved is just as hard", () => {
  const turned = goals.find((g) => g.name === "Pyramid2").cells.map(([x, y, z]) => [5 - z, y + 3, x]);
  assert.deepEqual(zonesOf(turned).points, of.Pyramid2.points);
});

test("always from 0 to 100, in one of the levels", () => {
  for (const d of [...Object.values(of), zonesOf(box(32, 2, 1)), zonesOf(box(8, 4, 2)), zonesOf([])]) {
    assert.ok(d.points >= 0 && d.points <= 100);
    assert.ok(LEVELS[levelOf(d.points)]);
  }
});

test("the ways to judge: zones, tries, halfway, and the players' times when there are", () => {
  const known = { zones: 80, tries: 30000 };
  assert.deepEqual(METHODS.map((m) => pointsBy(m, known)), [80, 90, 100, 80]);
  assert.equal(pointsBy("times", { ...known, pace: 5 }), 0);
  assert.equal(pointsBy("times", { ...known, pace: 1e6 }), 100);
  for (const m of METHODS) assert.equal(pointsBy(m, { zones: 80, tries: null }), 80, "without the simulated player the zones alone");
});
