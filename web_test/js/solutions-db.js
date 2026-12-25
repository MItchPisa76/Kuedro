// The solutions of a figure in the server's database: the Unity game's table (POST /query) for its figures, the
// table of the solutions found from build.html (GET /figures/solutions) for all the others.
import { dbQuery, firstNumber } from "./db.js?v=63ce9a945e";
import { encodeFigure, solutionOf } from "./figures.js?v=63ce9a945e";
import { countSql, inDatabase, solutionFromRow } from "./game.js?v=63ce9a945e";
import { figureSolutions } from "./shared-figures.js?v=63ce9a945e";
const PAST_ALL = 1e9; // from here on there are no solutions: only the total comes back
async function foundTotal(goal) {
    return (await figureSolutions(encodeFigure(goal.cells), PAST_ALL)).total;
}
/** The last solutions the server sent (it sends many in a row): the next one is often among them. */
let batch = { code: "", from: 0, texts: [] };
async function foundSolution(goal, index) {
    const code = encodeFigure(goal.cells);
    if (batch.code !== code || !batch.texts[index - batch.from])
        batch = { code, from: index, texts: (await figureSolutions(code, index)).solutions };
    const text = batch.texts[index - batch.from];
    return text?.length === goal.cells.length ? solutionOf(text, goal.cells) : null;
}
export const solutionsDb = {
    async total(goal) {
        return inDatabase(goal) ? firstNumber(await dbQuery(countSql(goal.name))) : foundTotal(goal);
    },
    async totals(goals) {
        const out = new Map();
        if (goals.some(inDatabase)) {
            const rows = await dbQuery("SELECT goal, COUNT(*) AS n FROM solutions GROUP BY goal");
            if (!Array.isArray(rows))
                throw new Error("bad answer");
            for (const r of rows)
                out.set(String(r.goal), Number(r.n));
        }
        for (const g of goals)
            if (!inDatabase(g))
                out.set(g.name, await foundTotal(g));
        return out;
    },
    async solution(goal, index) {
        if (!inDatabase(goal))
            return foundSolution(goal, index);
        const rows = await dbQuery(`SELECT * FROM solutions WHERE goal='${goal.name.replace(/'/g, "''")}' LIMIT ${Math.max(0, Math.floor(index))},1`);
        const row = Array.isArray(rows) ? rows[0] : null;
        return row ? solutionFromRow(goal, row) : null;
    },
};
