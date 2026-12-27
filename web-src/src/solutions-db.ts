// The solutions of a figure in the server's database: the Unity game's table `solutions` (POST /query) for its figures,
// for all the others those found from build.html: `solutionsNT`, made like that one.
import { dbQuery, firstNumber, type DbRow } from "./db.js";
import { LEVEL } from "./level-data.js";
import { codeOf } from "./figures.js";
import { countSql, inDatabase, solutionFromRow, type Goal, type Solution } from "./game.js";
import { JOLLYS_SQL } from "./jolly-shapes.js";
import { newGoals, type NewGoal } from "./goal-sources.js";
import type { Database } from "./solution-counts.js";

const NEW = "solutionsNT";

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

/** useNew: whether the solutions of the figures out of the Unity table are read from solutionsNT; without it they have none. */
export function createSolutionsDb(useNew: () => boolean): Database {
  /** `read` for a figure of goalsNT, `none` for the others. */
  async function fromNew<T>(goal: Goal, read: (row: NewGoal) => Promise<T>, none: T): Promise<T> {
    const row = useNew() ? (await newGoals()).get(codeOf(goal)) : null;
    return row ? read(row) : none;
  }
  return {
    total: async (goal) => (inDatabase(goal) ? firstNumber(await dbQuery(countSql(goal.name)))
      : fromNew(goal, newTotal, 0)),
    async totals(goals) {
      const out = new Map<string, number>();
      if (goals.some(inDatabase)) for (const [name, n] of await unityTotals()) out.set(name, n);
      const others = goals.filter((g) => !inDatabase(g)), found = others.length && useNew() ? newTotals() : null;
      found?.catch(() => {}); // told by fromNew
      for (const g of others) out.set(g.name, await fromNew(g, async (row) => (await found!).get(row.row) ?? 0, 0));
      return out;
    },
    solution: async (goal, index) => (inDatabase(goal) ? rowSolution(goal, index)
      : fromNew(goal, async (row) => { const r = await newRow(row, index); return r && solutionFromRow(row, r); }, null)),
  };
}
