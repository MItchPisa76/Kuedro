// The solutions of a figure in the server's database: the Unity game's table `solutions` (POST /query) for its figures,
// for all the others those found from build.html: `solutionsNT`, made like that one, or the first table,
// `figure_solutions`, where a solution is a text (figures.ts solutionOf).
import { dbQuery, firstNumber, type DbRow } from "./db.js";
import { LEVEL } from "./level-data.js";
import { codeOf, encodeFigure, solutionOf } from "./figures.js";
import { countSql, inDatabase, solutionFromRow, type Goal, type Solution } from "./game.js";
import { JOLLYS_SQL } from "./jolly-shapes.js";
import { newGoals, type NewGoal } from "./goal-sources.js";
import type { Database } from "./solution-counts.js";

const NEW = "solutionsNT", FIRST = "figure_solutions", BATCH = 50;

const inFirst = (code: string) => `FROM ${FIRST} WHERE code='${code}'`;
async function foundTotal(goal: Goal): Promise<number> {
  return firstNumber(await dbQuery(`SELECT COUNT(*) AS n ${inFirst(encodeFigure(goal.cells))}`));
}
/** The last solutions the server sent (many in a row): the next one is often among them. */
let batch = { code: "", from: 0, texts: [] as string[] };
async function foundSolution(goal: Goal, index: number): Promise<Solution | null> {
  const code = encodeFigure(goal.cells);
  if (batch.code !== code || !batch.texts[index - batch.from]) {
    const rows = await dbQuery(`SELECT solution ${inFirst(code)} ORDER BY id LIMIT ${Math.max(0, Math.floor(index))},${BATCH}`);
    batch = { code, from: index, texts: Array.isArray(rows) ? rows.map((r) => String(r.solution)) : [] };
  }
  const text = batch.texts[index - batch.from];
  return text?.length === goal.cells.length ? solutionOf(text, goal.cells) : null;
}

/** The solution at an index in the Unity game's table. */
async function rowSolution(goal: Pick<Goal, "name" | "ids" | "cells">, index: number): Promise<Solution | null> {
  const rows = await dbQuery(`SELECT * FROM solutions WHERE goal='${goal.name.replace(/'/g, "''")}' LIMIT ${Math.max(0, Math.floor(index))},1`);
  const row = Array.isArray(rows) ? rows[0] : null;
  return row ? solutionFromRow(goal, row) : null;
}
/** How many solutions each figure of the Unity game has in its table, by name. */
export async function unityTotals(timeout?: number): Promise<Map<string, number>> {
  const rows = await dbQuery(`SELECT goal, COUNT(*) AS n FROM solutions GROUP BY goal`, { timeout });
  if (!Array.isArray(rows)) throw new Error("bad answer");
  return new Map(rows.map((r) => [String(r.goal), Number(r.n)]));
}


// ---------------------------------------------------------------- solutionsNT: only with a shape the jolly has (jolly-shapes.ts); by the id of the figure in goalsNT, not by its name (textOfHex in db.ts says why)
const HASHES = [...LEVEL.pieces.map((p) => p.name), "J"].map((n) => "hash_" + n).join(", ");
const isOf = (goal: NewGoal) => `goal=(SELECT name FROM goalsNT WHERE id=${goal.row}) AND ${JOLLYS_SQL}`;
/** How many solutions a figure of goalsNT has; throws if the database does not say. */
export async function newTotal(goal: NewGoal): Promise<number> {
  const n = firstNumber(await dbQuery(`SELECT COUNT(*) AS n FROM ${NEW} WHERE ${isOf(goal)}`));
  if (!(n >= 0)) throw new Error("bad count");
  return n;
}
/** Its row at an index, in the order they were found; null if there is none. */
export async function newRow(goal: NewGoal, index: number): Promise<DbRow | null> {
  const rows = await dbQuery(`SELECT ${HASHES} FROM ${NEW} WHERE ${isOf(goal)} ORDER BY id LIMIT ${Math.max(0, Math.floor(index))},1`);
  return (Array.isArray(rows) && rows[0]) || null;
}
/** The number of each figure, by its id in goalsNT. */
export async function newTotals(): Promise<Map<number, number>> {
  const rows = await dbQuery(`SELECT id, (SELECT COUNT(*) FROM ${NEW} WHERE goal=goalsNT.name AND ${JOLLYS_SQL}) AS n FROM goalsNT`);
  if (!Array.isArray(rows)) throw new Error("bad answer");
  return new Map(rows.map((r) => [Number(r.id), Number(r.n)]));
}

/** useNew: whether the solutions of the figures out of the Unity table are read from solutionsNT; where it lacks them, from figure_solutions. */
export function createSolutionsDb(useNew: () => boolean): Database {
  /** `read` from solutionsNT, or `old` for a figure it does not have and for a server without that table. */
  async function fromNew<T>(goal: Goal, read: (row: NewGoal) => Promise<T>, old: () => Promise<T>): Promise<T> {
    if (useNew()) {
      try {
        const row = (await newGoals()).get(codeOf(goal));
        if (row) return await read(row);
      } catch { /* the old table */ }
    }
    return old();
  }
  return {
    total: async (goal) => (inDatabase(goal) ? firstNumber(await dbQuery(countSql(goal.name)))
      : fromNew(goal, newTotal, () => foundTotal(goal))),
    async totals(goals) {
      const out = new Map<string, number>();
      if (goals.some(inDatabase)) for (const [name, n] of await unityTotals()) out.set(name, n);
      const others = goals.filter((g) => !inDatabase(g)), found = others.length && useNew() ? newTotals() : null;
      found?.catch(() => {}); // told by fromNew
      for (const g of others) out.set(g.name, await fromNew(g, async (row) => (await found!).get(row.row) ?? 0, () => foundTotal(g)));
      return out;
    },
    solution: async (goal, index) => (inDatabase(goal) ? rowSolution(goal, index)
      : fromNew(goal, async (row) => { const r = await newRow(row, index); return r && solutionFromRow(row, r); }, () => foundSolution(goal, index))),
  };
}
