// Converts the Unity database cache into data/goals.json (target figures, solution counts, stored solutions).
// Usage: node scripts/import-goals.mjs <GoalsA.json> [GoalsB.json] [more solution files...]
//   GoalsA.json: rows of "SELECT * FROM goals INNER JOIN counts ON goals.name = counts.goal ORDER BY level"
//   GoalsB.json: one stored solution per goal (columns hash_X ... hash_J, goal)
//   more files: rows of "SELECT * FROM solutions WHERE goal='...' LIMIT n" (same columns), as many per
//   goal as wanted: the challenge mode picks among them, the first stays the one the hints follow
// The files are in the Data/ folder of the published Unity WebGL build (MItchPisa76/Kuedro).
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { goalsFromUnity } from "../js/game.js";

const [goalsFile, ...solutionFiles] = process.argv.slice(2);
if (!goalsFile) {
  console.error("Usage: node scripts/import-goals.mjs <GoalsA.json> [GoalsB.json]");
  process.exit(1);
}
const read = async (f) => JSON.parse(await readFile(f, "utf8"));
const rows = [];
for (const f of solutionFiles) rows.push(...(await read(f)));
const goals = goalsFromUnity(await read(goalsFile), rows);
const out = fileURLToPath(new URL("../data/goals.json", import.meta.url));
// one goal per line keeps the file readable and the diffs small
await writeFile(out, "[\n" + goals.map((g) => JSON.stringify(g)).join(",\n") + "\n]\n");
for (const g of goals)
  console.log(`${g.name}: ${g.cells.length} cells, ${g.solutions} solutions, stored solutions: ${g.stored ? g.stored.length : g.solution ? 1 : 0}`);
