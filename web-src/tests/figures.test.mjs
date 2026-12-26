import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boxCells } from "../js/game.js";
import { encodeFigure, decodeFigure, partsFit, parts, toGoal, customGoals, saveFigure, loadFigures, deleteFigure, freeTitle, uniqueTitle, goalName } from "../js/figures.js";

const goals = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));
const set = (cells) => cells.map(String).sort().join("|");

/** A stand-in for the browser's localStorage. */
function fakeStorage() {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
}

test("a figure's code gives back its cells, wherever it was built", () => {
  for (const g of goals) {
    const code = encodeFigure(g.cells);
    assert.match(code, /^\d+x\d+x\d+-[\w-]+$/);
    const back = decodeFigure(code);
    assert.equal(back.length, 64, g.name);
    assert.equal(encodeFigure(back.map(([x, y, z]) => [x + 3, y, z + 5])), code, g.name);
  }
  assert.equal(set(decodeFigure(encodeFigure(boxCells([4, 4, 4])))), set(boxCells([4, 4, 4])));
});

test("a wrong code is refused", () => {
  for (const c of ["", "null", "4x4", "4x4x4-", "0x4x4-AA", "99x4x4-AAAA", "4x4x4-AAAA", "4x4x4-!!"]) assert.equal(decodeFigure(c), null, c);
  assert.equal(toGoal({ title: "x", code: encodeFigure(boxCells([3, 1, 1])), solution: null }), null); // not 64 cubes
});

test("parts: each takes whole pieces, one of them the square of 4", () => {
  for (const g of goals) assert.ok(partsFit(g.cells), g.name);
  const apart = (a, b) => [...boxCells(a), ...boxCells(b).map(([x, y, z]) => [x + 8, y, z])];
  assert.equal(parts(apart([6, 1, 9], [2, 1, 5])).length, 2);
  assert.ok(partsFit(apart([6, 1, 9], [2, 1, 5]))); // 54 + 10
  assert.ok(!partsFit(apart([7, 1, 9], [1, 1, 1]))); // 63 + 1
});

test("figures kept: same shape replaced, then listed as goals of the game", () => {
  fakeStorage();
  const cube = encodeFigure(boxCells([4, 4, 4])), flat = encodeFigure(boxCells([8, 1, 8])), slab = encodeFigure(boxCells([8, 2, 4]));
  const titles = () => new Set(loadFigures().map((f) => f.title));
  assert.equal(freeTitle(titles()), "Figura 1");
  saveFigure({ title: "Figura 1", code: cube, solution: null });
  saveFigure({ title: "B", code: flat, solution: null });
  assert.equal(uniqueTitle("B", titles()), "B (2)", "another figure does not take its name");
  assert.equal(uniqueTitle("C", titles()), "C");
  assert.equal(uniqueTitle("x".repeat(30), new Set(["x".repeat(30)])), "x".repeat(26) + " (2)", "never longer than a title");
  saveFigure({ title: "A", code: cube, solution: null });
  assert.deepEqual(loadFigures().map((f) => f.title + f.code), ["A" + cube, "B" + flat]);
  saveFigure({ title: "Figura 1", code: slab, solution: null });
  assert.equal(freeTitle(titles()), "Figura 2");
  deleteFigure(cube);
  assert.deepEqual(customGoals("").map((g) => g.title), ["B", "Figura 1"]);
  // a link holds the whole figure; one already kept is not listed twice
  assert.deepEqual(customGoals(`?goal=${goalName(cube)}&title=Dal+link`).map((g) => g.title), ["B", "Figura 1", "Dal link"]);
  assert.equal(customGoals(`?goal=${goalName(flat)}`).length, 2);
  assert.equal(customGoals("?goal=mia-rotto").length, 2);
  deleteFigure(flat);
  assert.equal(loadFigures().length, 1);
});
