// The solutions of the original database (the Unity game's tables goals and solutions) beside those found by the searches
// of «Trova le soluzioni», for the page /stats: the questions to the server and the comparison, without the page
// (tests/original-solutions.test.mjs). The two databases give different names to a figure: it is the same if its shape is.
import { dbQuery, textOfHex } from "./db.js?v=fbaa5058c9";
import { encodeFigure } from "./figures.js?v=fbaa5058c9";
import { goalsFromUnity } from "./game.js?v=fbaa5058c9";
import { unityTotals } from "./solutions-db.js?v=fbaa5058c9";
const TIMEOUT = 120000; // counting all the solutions is slow on the server
export const ORIGINAL_SQL = "SELECT name, hashSeeds, level FROM goals";
export const MADE_SQL = "SELECT hex(name) AS name, hashSeeds, level FROM goalsNT";
const rowsOf = async (sql) => {
    const rows = await dbQuery(sql);
    if (!Array.isArray(rows))
        throw new Error("bad answer");
    return rows;
};
export const readOriginals = (rows, totals) => goalsFromUnity(rows).map((g) => ({ name: g.name, code: encodeFigure(g.cells), total: totals.get(g.name) ?? 0 }));
export const readMade = (rows) => new Map(goalsFromUnity(rows.map((r) => ({ ...r, name: textOfHex(r.name) }))).map((g) => [g.name, { code: encodeFigure(g.cells), cells: g.cells, ids: g.ids }]));
/** The figures of goalsNT. Throws if the server does not give them, after a few tries. */
export async function loadMade(waits = [1500, 5000]) {
    for (const wait of waits) {
        try {
            return readMade(await rowsOf(MADE_SQL));
        }
        catch {
            await new Promise((ok) => setTimeout(ok, wait));
        }
    }
    return readMade(await rowsOf(MADE_SQL));
}
/** Throws if the original tables cannot be read; without goalsNT there is only nothing to compare them with. */
export async function loadOriginals(made) {
    const [rows, totals] = await Promise.all([rowsOf(ORIGINAL_SQL), unityTotals(TIMEOUT)]);
    return { figures: readOriginals(rows, totals), made };
}
/** The original figure with the shape of a figure of goalsNT, if any. */
export function originalOf({ figures, made }, name) {
    const code = made.get(name)?.code;
    return code === undefined ? undefined : figures.find((f) => f.code === code);
}
/** The search made on the shape of an original figure: a finished one if there is, else the one that found the most. */
export function searchOf({ made }, figure, searches) {
    return searches.filter((s) => made.get(s.goal)?.code === figure.code)
        .sort((a, b) => Number(b.finished) - Number(a.finished) || (b.found ?? 0) - (a.found ?? 0))[0];
}
const number = (n) => n.toLocaleString("it-IT", { useGrouping: "always" });
/** What the original database lacks, or has more, against a search; before the end of the search nobody can say. */
export function compareText(total, search) {
    if (!search)
        return "ricerca mai fatta";
    if (search.found === null)
        return "la ricerca non dice quante sono";
    if (!search.finished)
        return "ricerca non finita";
    const missing = search.found - total;
    if (!missing)
        return "le stesse trovate dalla ricerca";
    if (missing < 0)
        return `${number(-missing)} in più della ricerca`;
    const share = Math.min(99.9, Math.floor(total / search.found * 1000) / 10); // never 100% if some are missing
    return `ne mancano ${number(missing)}: ha il ${share.toLocaleString("it-IT")}% di quelle trovate`;
}
