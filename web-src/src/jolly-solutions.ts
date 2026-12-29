// The solutions found by «Trova le soluzioni» by the shape the jolly has in them (column jollyId of solutionsNT), for the page
// /stats: the questions to the server and what the answers mean, without the page (tests/jolly-solutions.test.mjs).
import { dbQuery, sqlText, type DbRow } from "./db.js";
import type { Piece } from "./figure-search.js";
import { solutionFromRow, type Goal } from "./game.js";
import { OTHERS } from "./jolly-shapes.js";
import { LEVEL } from "./level-data.js";

/** How many solutions a shape of the jolly has. */
export interface ShapeCount { name: string; count: number }
/** shapes: those of the jolly, the most frequent first, without the ones never used. never: these. others: with a shape the jolly has not (not in total). unnamed: without the name of the shape in the database. */
export interface JollyCounts { shapes: ShapeCount[]; never: string[]; total: number; others: ShapeCount[]; unnamed: number }
/** A solution, the jolly first. id: its number in the table. */
export interface JollySolution { id: number; pieces: Piece[] }

const TIMEOUT = 120000; // counting is slow on the server
/** How many solutions are asked at a time. */
const BATCH = 20;
const HASHES = [...LEVEL.pieces.map((p) => p.name), "J"].map((n) => "hash_" + n).join(", ");
export const FORMS = (LEVEL.jollyForms ?? []).map((f) => f.name);

/** By the column as it is: the server only goes through its index solutionsNT_shape (goal, jollyId, id). */
export const countsSql = (goal: string): string =>
  `SELECT jollyId AS shape, COUNT(*) AS n FROM solutionsNT WHERE goal = ${sqlText(goal)} GROUP BY jollyId`;
/** Those after the solution with this id, in the order they were found. */
export const solutionsSql = (goal: string, shape: string, after: number): string =>
  `SELECT id, ${HASHES} FROM solutionsNT WHERE goal = ${sqlText(goal)} AND jollyId = '${shape}' AND id > ${after} ORDER BY id LIMIT ${BATCH}`;

export function readCounts(rows: DbRow[]): JollyCounts {
  const of = new Map<string, number>();
  for (const r of rows) of.set(String(r.shape ?? ""), (of.get(String(r.shape ?? "")) ?? 0) + Number(r.n)); // without a name: "" or null
  const sum = (names: string[]) => names.reduce((s, name) => s + (of.get(name) ?? 0), 0);
  const found = (names: string[]) => names.map((name) => ({ name, count: of.get(name) ?? 0 })).filter((s) => s.count).sort((a, b) => b.count - a.count);
  return { shapes: found(FORMS), never: FORMS.filter((name) => !of.get(name)), total: sum(FORMS), others: found(OTHERS.map((o) => o.name)), unnamed: of.get("") ?? 0 };
}
/** figure: with the ids of its cells in goalsNT. */
export const readSolutions = (rows: DbRow[], figure: Pick<Goal, "cells" | "ids">): JollySolution[] => rows.flatMap((row) => {
  const solution = solutionFromRow(figure, row);
  if (!solution) return [];
  const pieces = Object.entries(solution).map(([name, cells]) => ({ name, cells }));
  return [{ id: Number(row.id), pieces: pieces.sort((a, b) => Number(b.name === "J") - Number(a.name === "J")) }];
});

async function ask(sql: string): Promise<DbRow[]> {
  const rows = await dbQuery(sql, { timeout: TIMEOUT });
  if (!Array.isArray(rows)) throw new Error("bad answer");
  return rows;
}
export const loadCounts = async (goal: string): Promise<JollyCounts> => readCounts(await ask(countsSql(goal)));
export const loadSolutions = async (goal: string, shape: string, after: number, figure: Pick<Goal, "cells" | "ids">): Promise<JollySolution[]> =>
  readSolutions(await ask(solutionsSql(goal, shape, after)), figure);
