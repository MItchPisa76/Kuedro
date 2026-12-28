// Inside a range of a search (src/range-explorer.ts, page /stats), with the search itself in place of its worker.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.location ??= { search: "" };
const { createExplorer } = await import("../js/range-explorer.js");
const { pathOf, pathText } = await import("../js/cover-search.js");
const { searchOf } = await import("../js/figure-search.js");
const { encodeFigure, decodeFigure } = await import("../js/figures.js");
const { isJollys, jollyNamer } = await import("../js/jolly-shapes.js");
const code = encodeFigure(JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8")).find((g) => g.name === "RockHorns").cells);
const cells = decodeFigure(code), { search, columns, names, piece } = searchOf(cells), jolly = jollyNamer(cells);

/** A go of the worker is one solution or `steps` steps. */
function runner(steps, log = []) {
  return { log, close() {}, async run({ prefix, at }) {
    log.push(prefix);
    const solutions = [];
    const end = search.run({ prefix: pathOf(prefix), at: at === null ? null : pathOf(at), pause: (n) => n >= steps, onSolution: (path) => {
      const letters = Array(64).fill("J");
      for (const row of path) for (const c of columns[row]) letters[c] = names[row];
      const text = letters.join("");
      solutions.push({ text, jolly: jolly(text) });
      return isJollys(jolly(text));
    } });
    return { at: end.at && pathText(end.at), solutions, deepest: end.deepest.map(piece) };
  } };
}
const until = async (ok) => { for (let i = 0; i < 5000 && !ok(); i++) await new Promise((r) => setTimeout(r, 1)); assert.ok(ok()); };

test("the solutions of a range one after the other, each whole and with the pieces of the range", async () => {
  const explorer = createExplorer(code, () => {}, runner(1024));
  explorer.want("", 3);
  await until(() => explorer.of("").solutions.length >= 3);
  const { solutions, deepest } = explorer.of("");
  assert.equal(solutions.length, 3, "and no more than asked");
  for (const s of solutions) assert.deepEqual([s.length, s.flatMap((p) => p.cells.map(String)).sort()], [13, cells.map(String).sort()]);
  assert.equal(new Set(solutions.map((s) => JSON.stringify(s))).size, 3);
  assert.equal(deepest.length, 12);
  explorer.want("", 1e9);
  await until(() => explorer.of("").finished);
  assert.equal(explorer.of("").solutions.length, 162);
});

test("a range without solutions: how far one gets; another one wanted takes its place", async () => {
  const plan = search.plan().map(pathText), empty = plan.find((p) => { let any = false; search.run({ prefix: pathOf(p), at: null, pause: () => false, onSolution: () => (any = true) }); return !any; });
  const run = runner(1024), explorer = createExplorer(code, () => {}, run);
  explorer.want("", 1e9);
  explorer.want(empty);
  await until(() => explorer.of(empty).finished);
  assert.equal(explorer.of(empty).solutions.length, 0);
  assert.ok(explorer.of(empty).deepest.length < 13);
  assert.ok(run.log.filter((p) => p === "").length <= 1, "the first was left");
});
