// Where the game reads the figures and their solutions from, chosen in ⚙ (setting «sources»): the tables of the server's
// database. The figures of `goals` come with the game (data/goals.json); the others are asked when the menu opens.
import { dbQuery, textOfHex } from "./db.js?v=9119a418e3";
import { codeOfName, encodeFigure, isCustomName, toGoal } from "./figures.js?v=9119a418e3";
import { goalsFromUnity, inDatabase } from "./game.js?v=9119a418e3";
import { readOpts } from "./level-options.js?v=9119a418e3";
import { sharedFigures } from "./shared-figures.js?v=9119a418e3";
/** Each table of figures, with that of its solutions. */
export const SOURCES = {
    goals: "Le figure del gioco; le loro soluzioni sono nella tabella solutions",
    goalsNT: "Le figure create con «Crea una figura»; le loro soluzioni sono nella tabella solutionsNT",
    figures: "La prima tabella delle figure create, con le soluzioni in figure_solutions: sarà eliminata",
};
export const SOURCE_NAMES = Object.keys(SOURCES);
/** The setting ("goals,goalsNT") as a list, and with a source turned on or off: one at least stays on. */
export const readSources = (setting) => {
    const on = setting.split(",").map((s) => s.trim());
    const list = SOURCE_NAMES.filter((s) => on.includes(s));
    return list.length ? list : ["goals"];
};
export const toggleSource = (setting, source) => {
    const on = readSources(setting), next = on.includes(source) ? on.filter((s) => s !== source) : [...on, source];
    return (next.length ? next : on).join(",");
};
let asked = null;
/** Its figures by code, in the order of their levels; asked once. Throws if the server does not answer or has no such table. */
export function newGoals() {
    asked ??= dbQuery("SELECT id, hex(name) AS name, hashSeeds, level, hex(opts) AS opts FROM goalsNT").then((answer) => {
        if (!Array.isArray(answer))
            throw new Error("bad answer");
        const rows = answer.map((r) => ({ ...r, name: textOfHex(r.name) }));
        const of = new Map(answer.map((r, i) => [rows[i].name, { row: Number(r.id), opts: readOpts(textOfHex(r.opts)) }]));
        return new Map(goalsFromUnity(rows).map((g) => [encodeFigure(g.cells), { ...g, ...of.get(g.name) }]));
    });
    asked.catch(() => { asked = null; }); // asked again the next time
    return asked;
}
// ---------------------------------------------------------------- the figures of a source
/** The code of a goal's figure: the same shape has the same one in every table. */
export const codeOf = (goal) => (isCustomName(goal.name) ? codeOfName(goal.name) : encodeFigure(goal.cells));
/** The figures of a source as goals of the game (not of `goals`: they are there already). null: goalsNT cannot be read. */
export async function goalsOf(source) {
    const list = [];
    if (source === "figures")
        for (const f of await sharedFigures())
            list.push({ goal: toGoal(f) });
    else {
        const table = await newGoals().catch(() => null);
        if (!table)
            return null;
        for (const [code, { name, level, opts }] of table)
            list.push({ goal: toGoal({ title: name, code, solution: null }), level, opts });
    }
    return list.flatMap(({ goal, level, opts }) => (goal ? [{ ...goal, shared: true, source, ...(level === undefined ? {} : { level }), ...(opts ? { opts } : {}) }] : []));
}
/** Whether each figure is in the menu with these sources: the player's own always, and each shape once (the first). */
export function shownGoals(goals, on) {
    const seen = new Set();
    return goals.map((g) => {
        const source = g.source ?? (g.custom ? null : "goals");
        if (source && !on.includes(source))
            return false;
        const code = codeOf(g);
        return !seen.has(code) && !!seen.add(code);
    });
}
export const ORIGINS = {
    goals: "Dalla tabella goals; le soluzioni sono in solutions",
    goalsNT: "Dalla tabella goalsNT; le soluzioni sono in solutionsNT",
    figures: "Dalla tabella figures; le soluzioni sono in figure_solutions",
    file: "Dal file del gioco: non è in nessuna delle tabelle lette",
    browser: "Solo in questo browser: non è in nessuna delle tabelle lette",
};
/** The origin of each figure. One of the game's file or of the player that a table has too (hidden, as a second one) comes from that table. */
export function originsOf(goals, on) {
    const tables = new Map();
    for (const g of goals)
        if (g.source && on.includes(g.source) && !tables.has(codeOf(g)))
            tables.set(codeOf(g), g.source);
    return goals.map((g) => (inDatabase(g) ? "goals" : g.source ?? tables.get(codeOf(g)) ?? (g.custom ? "browser" : "file")));
}
