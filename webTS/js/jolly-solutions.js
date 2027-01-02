// The solutions found by «Trova le soluzioni» by the shape the jolly has in them (column jollyId of solutionsNT), for the page
// /stats: the questions to the server and what the answers mean, without the page (tests/jolly-solutions.test.mjs).
import { dbQuery, sqlText } from "./db.js?v=4dfe4f84c4";
import { solutionFromRow } from "./game.js?v=4dfe4f84c4";
import { OTHERS } from "./jolly-shapes.js?v=4dfe4f84c4";
import { LEVEL } from "./level-data.js?v=4dfe4f84c4";
const TIMEOUT = 120000; // counting is slow on the server
/** How many solutions are asked at a time. */
const BATCH = 20;
const HASHES = [...LEVEL.pieces.map((p) => p.name), "J"].map((n) => "hash_" + n).join(", ");
export const FORMS = (LEVEL.jollyForms ?? []).map((f) => f.name);
/** By the column as it is: the server only goes through its index solutionsNT_shape (goal, jollyId, id). */
export const countsSql = (goal) => `SELECT jollyId AS shape, COUNT(*) AS n FROM solutionsNT WHERE goal = ${sqlText(goal)} GROUP BY jollyId`;
/** Those after the solution with this id, in the order they were found. */
export const solutionsSql = (goal, shape, after) => `SELECT id, ${HASHES} FROM solutionsNT WHERE goal = ${sqlText(goal)} AND jollyId = '${shape}' AND id > ${after} ORDER BY id LIMIT ${BATCH}`;
export function readCounts(rows) {
    const of = new Map();
    for (const r of rows)
        of.set(String(r.shape ?? ""), (of.get(String(r.shape ?? "")) ?? 0) + Number(r.n)); // without a name: "" or null
    const sum = (names) => names.reduce((s, name) => s + (of.get(name) ?? 0), 0);
    const found = (names) => names.map((name) => ({ name, count: of.get(name) ?? 0 })).filter((s) => s.count).sort((a, b) => b.count - a.count);
    return { shapes: found(FORMS), never: FORMS.filter((name) => !of.get(name)), total: sum(FORMS), others: found(OTHERS.map((o) => o.name)), unnamed: of.get("") ?? 0 };
}
/** figure: with the ids of its cells in goalsNT. */
export const readSolutions = (rows, figure) => rows.flatMap((row) => {
    const solution = solutionFromRow(figure, row);
    if (!solution)
        return [];
    const pieces = Object.entries(solution).map(([name, cells]) => ({ name, cells }));
    return [{ id: Number(row.id), pieces: pieces.sort((a, b) => Number(b.name === "J") - Number(a.name === "J")) }];
});
async function ask(sql) {
    const rows = await dbQuery(sql, { timeout: TIMEOUT });
    if (!Array.isArray(rows))
        throw new Error("bad answer");
    return rows;
}
export const loadCounts = async (goal) => readCounts(await ask(countsSql(goal)));
export const loadSolutions = async (goal, shape, after, figure) => readSolutions(await ask(solutionsSql(goal, shape, after)), figure);
