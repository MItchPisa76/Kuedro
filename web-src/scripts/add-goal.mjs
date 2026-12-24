// Adds one of the game's own figures (not in the Unity database) to data/goals.json, or writes it again,
// with all its solutions.
// Usage: npm run compile && node scripts/add-goal.mjs <Name>   (the drawing is figures/<Name>.txt)
// The drawing is the figure seen from the front, standing on the last line: each digit is how many cubes
// deep the figure is there, towards the viewer; a dot is empty. The name shown goes in src/goal-names.ts.
import { readFile, writeFile } from "node:fs/promises";
import { Game, countCovers, layoutOf, partialProblem, solutionOfLayout } from "../js/game.js";
import { CUBES, parts } from "../js/figures.js";
import { LEVEL } from "../js/level-data.js";

const MAX_SOLUTIONS = 1000; // more would make the file heavy
const name = process.argv[2];
if (!/^\w+$/.test(name ?? "")) {
  console.error("Usage: node scripts/add-goal.mjs <Name>");
  process.exit(1);
}
const lines = (await readFile(new URL(`../figures/${name}.txt`, import.meta.url), "utf8")).trim().split(/\r?\n/);
const cells = lines.flatMap((line, row) => [...line].flatMap((d, x) =>
  Array.from({ length: Number(d) || 0 }, (_, z) => [x, lines.length - 1 - row, z])));
if (cells.length !== CUBES || parts(cells).length !== 1) throw new Error(`${name}: ${cells.length} cubes in ${parts(cells).length} parts`);

const game = new Game(LEVEL, { name, level: 0, solutions: 0, cells, solution: null });
const { rows, ncol, meta } = partialProblem(game, []);
const all = [];
const { count, complete } = countCovers(rows, ncol, { limit: MAX_SOLUTIONS, all });
if (!count) throw new Error(`${name}: the 13 pieces cannot make this figure`);
if (count >= MAX_SOLUTIONS || !complete) throw new Error(`${name}: more than ${MAX_SOLUTIONS} solutions`);
const layouts = all.map((used) => layoutOf(cells, Object.fromEntries(used.map((r) => {
  const { pi, pos, rot, formIndex } = meta[r], p = game.pieces[pi];
  if (p.forms && formIndex !== null) p.setCells(p.forms[formIndex].cells);
  return [p.isJolly ? "J" : p.name, p.worldCells(pos, rot)];
}))));

const out = new URL("../data/goals.json", import.meta.url);
const goals = JSON.parse(await readFile(out, "utf8"));
const at = goals.findIndex((g) => g.name === name);
const goal = {
  name, level: at < 0 ? Math.max(...goals.map((g) => g.level)) + 1 : goals[at].level,
  solutions: count, cells, solution: solutionOfLayout(cells, layouts[0]), layouts,
};
goals.splice(at < 0 ? goals.length : at, 1, goal);
// one goal per line keeps the file readable and the diffs small
await writeFile(out, "[\n" + goals.map((g) => JSON.stringify(g)).join(",\n") + "\n]\n");
console.log(`${name}: ${cells.length} cells, ${count} solutions`);
