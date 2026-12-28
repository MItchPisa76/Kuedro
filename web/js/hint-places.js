// «Aiuto» asks the database where a piece can go: its places in the solutions that hold the other pieces placed
// right, where they lie now. The piece itself is left out of the question, even when it lies in the figure.
import { dbQuery } from "./db.js?v=92aef690ae";
import { hashColumn, inDatabase, jollyFits, key, placedHashes, solutionFromRow, solutionsWith } from "./game.js?v=92aef690ae";
import { codeOf } from "./figures.js?v=92aef690ae";
import { newGoals } from "./goal-sources.js?v=92aef690ae";
import { JOLLYS_SQL } from "./jolly-shapes.js?v=92aef690ae";
const PLACES = 40, WITH_JOLLY = 400; // rows asked; more when many may have a shape the jolly cannot take
const REST = 30000; // ms without asking after a failure
let downUntil = 0;
/** The figure as its table knows it, with the start of the condition; null: no table with a column for each piece has it. */
async function tableOf(goal, useNew) {
    if (inDatabase(goal))
        return { goal, table: "solutions", where: `goal='${goal.name.replace(/'/g, "''")}'` };
    const row = useNew ? (await newGoals()).get(codeOf(goal)) : null;
    return row ? { goal: row, table: "solutionsNT", where: `goal=(SELECT name FROM goalsNT WHERE id=${row.row}) AND ${JOLLYS_SQL}` } : null;
}
async function ask(game, piece, useNew, timeout) {
    const t = await tableOf(game.goal, useNew);
    if (!t)
        return [];
    const column = hashColumn(piece), { jolly } = game;
    // a challenge may hold the jolly to one shape: then its cells are asked too, to leave out the solutions with another
    const held = !!jolly?.forms && jolly !== piece && !(jolly.onBoard && jolly.state === "ok") && jolly.formIndices().length < jolly.forms.length;
    const rows = await dbQuery(`SELECT DISTINCT ${column}${held ? ", hash_J" : ""} FROM ${t.table} WHERE ${t.where}${solutionsWith(placedHashes(game, piece, t.goal))} LIMIT ${held ? WITH_JOLLY : PLACES}`, { timeout });
    if (!Array.isArray(rows))
        throw new Error("bad answer");
    return rows.flatMap((r) => {
        const sol = solutionFromRow(t.goal, { [column]: r[column], ...(held ? { hash_J: r.hash_J } : {}) });
        const cells = sol?.[column.slice(5)];
        return cells && (!held || jollyFits(game, sol.J)) ? [cells.map(key).sort().join("|")] : [];
    });
}
export async function placesInDatabase(game, piece, useNew, wait) {
    const none = { places: [], answered: false };
    if (!game.goal || Date.now() < downUntil)
        return none;
    let timer;
    try {
        const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("late")), wait); });
        return { places: await Promise.race([ask(game, piece, useNew, wait), late]), answered: true };
    }
    catch {
        downUntil = Date.now() + REST;
        return none;
    }
    finally {
        clearTimeout(timer);
    }
}
