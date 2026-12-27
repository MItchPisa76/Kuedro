// The solutions of the figures in every table of the database: how many, and whether they are all there.
// Only questions to the server and rules, no page (tests/search-coverage.test.mjs); shown on the cards of the menu
// (app/goal-menu.ts) and in the list of figures of build.html (build.ts).
import { SEARCH_VERSION } from "./cover-search.js?v=ec1fc07319";
import { dbQuery, textOfHex } from "./db.js?v=ec1fc07319";
import { shapeCode, shapeCodeOf } from "./figures.js?v=ec1fc07319";
import { SOURCE_NAMES, newGoals } from "./goal-sources.js?v=ec1fc07319";
import { newTotals } from "./solutions-db.js?v=ec1fc07319";
/** goalsNT_stats.finished, by its number: redo = the last check found fewer solutions than the search did, or wrong ones. */
const STATES = ["open", "done", "checking", "redo"];
const SHARE = "MIN(1.0, COALESCE((SELECT SUM(share * weight) FROM goalsNT_part WHERE goalsNT_part.goal = goalsNT_stats.goal), 0) / MAX(parts, 1))";
const NEW_SQL = `SELECT hex(goal) AS goal, version, finished, found, CASE WHEN finished THEN 1 ELSE ${SHARE} END AS share FROM goalsNT_stats`;
const FIRST_SQL = "SELECT code, version, finished, CASE WHEN finished THEN 1 ELSE COALESCE((SELECT SUM(share) FROM figure_parts WHERE figure_parts.code = figure_searches.code), 0) / MAX(parts, 1) END AS share FROM figure_searches";
const FIRST_COUNT_SQL = "SELECT code, COUNT(*) AS n FROM figure_solutions GROUP BY code";
const readSearch = (r, found) => ({ version: Number(r.version), state: STATES[Number(r.finished)] ?? "open", found, share: Number(r.share) || 0 });
async function rowsOf(sql) {
    const rows = await dbQuery(sql);
    if (!Array.isArray(rows))
        throw new Error("bad answer");
    return rows;
}
async function newSearches() {
    const [rows, goals] = await Promise.all([rowsOf(NEW_SQL), newGoals()]);
    const byName = new Map([...goals].map(([code, { name, row }]) => [name, { code, row }]));
    // the statistics know the number; only those of an old search lack it, and counting the solutions is slow
    const counted = rows.some((r) => r.found == null) ? await newTotals() : null;
    return new Map(rows.flatMap((r) => {
        const g = byName.get(textOfHex(r.goal));
        return g ? [[shapeCode(g.code), readSearch(r, r.found == null ? counted?.get(g.row) ?? 0 : Number(r.found))]] : [];
    }));
}
/** The first table is not written any more: its solutions are counted once in a visit. */
let firstCounts = null;
function countFirst() {
    firstCounts ??= rowsOf(FIRST_COUNT_SQL).then((rows) => new Map(rows.map((r) => [String(r.code), Number(r.n)])));
    firstCounts.catch(() => { firstCounts = null; }); // asked again the next time
    return firstCounts;
}
async function firstSearches() {
    const [rows, counts] = await Promise.all([rowsOf(FIRST_SQL), countFirst()]);
    const never = [...counts].map(([code, found]) => [code, { version: 0, state: "open", found, share: 0 }]);
    return new Map([...never, ...rows.map((r) => [String(r.code), readSearch(r, counts.get(String(r.code)) ?? 0)])]);
}
/** Every table, also one the menu does not read the figures from: it may have solutions of theirs. Never throws. */
export async function loadSearches() {
    const [goalsNT, figures] = await Promise.all([newSearches().catch(() => null), firstSearches().catch(() => null)]);
    return { goalsNT, figures };
}
const NO_ANSWER = { is: "error", brief: "errore", why: "errore: il database non risponde o la tabella non si legge" };
const NEVER = { is: "open", brief: "incompleto?", why: "ricerca delle soluzioni mai avviata, non si sa se sono tutte" };
const number = (n) => n.toLocaleString("it-IT");
/** "37%": never 100% before the end. */
export const percent = (share) => `${Math.min(99.9, Math.floor(share * 1000) / 10).toLocaleString("it-IT")}%`;
function ofSearch(s, version) {
    if (!s || (!s.version && !s.share))
        return NEVER;
    if (s.version < version)
        return { is: "open", brief: "da rifare", why: "ricerca da rifare con il metodo nuovo" };
    switch (s.state) {
        case "done": return { is: "done", share: 1, brief: "", why: "ricerca delle soluzioni completata" };
        case "checking": return { is: "checking", share: 1, brief: "in riflessione", why: "ricerca finita, il server sta facendo il controllo finale" };
        case "redo": return { is: "error", brief: "da rifare", why: "il controllo finale ha trovato soluzioni mancanti o sbagliate: ricerca da rifare" };
        default: return { is: "open", share: s.share, brief: percent(s.share), why: `ricerca delle soluzioni non completata, esplorato ${percent(s.share)}` };
    }
}
/** From solution-counts.ts, without the number of the game's file. */
export const unityCount = (known) => ({ total: !known || known.origin === "file" ? 0 : known.total, answered: !!known?.answered });
/** The coverage of a figure in a table. unity: its solutions in `goals`; searches: null until they are asked. */
export function coverageOf(goal, origin, { total, answered }, searches) {
    if (origin === "file" || origin === "browser")
        return { is: "none", brief: "", why: "" };
    if (!searches)
        return { is: "waiting", brief: "", why: "" };
    if (origin !== "goals") {
        const list = searches[origin];
        return list ? ofSearch(list.get(shapeCodeOf(goal)), origin === "goalsNT" ? SEARCH_VERSION : 0) : NO_ANSWER;
    }
    // `goals`: its table (solutions) says nothing of a search. The one done from build.html on the same shape knows how many there are
    if (!answered && (!total || !searches.goalsNT))
        return NO_ANSWER;
    const s = searches.goalsNT?.get(shapeCodeOf(goal));
    if (s?.state !== "done" || s.version < SEARCH_VERSION || !s.found)
        return { is: "open", brief: "incompleto?", why: "non si sa se le soluzioni sono tutte: la ricerca di «Crea una figura» non è completata" };
    return total >= s.found ? { is: "done", share: 1, brief: "", why: "le soluzioni ci sono tutte" }
        : { is: "open", share: total / s.found, brief: percent(total / s.found), why: `ci sono ${number(total)} soluzioni su ${number(s.found)}, il ${percent(total / s.found)}` };
}
/** First the table the figure comes from, then every other one that has solutions of the same shape. */
export function tableStates(goal, origin, unity, searches) {
    const totalIn = (table) => {
        if (table === "goals")
            return unity.answered || unity.total ? unity.total : null;
        const list = table === "goalsNT" || table === "figures" ? searches?.[table] : null;
        return list ? list.get(shapeCodeOf(goal))?.found ?? 0 : null;
    };
    const tables = [origin, ...SOURCE_NAMES.filter((t) => t !== origin && totalIn(t))];
    return tables.map((table) => ({ table, total: totalIn(table), ...coverageOf(goal, table, unity, searches) }));
}
/** "goalsNT 12.345 · 40%" */
export const stateText = ({ table, total, brief }) => table + (total === null ? "" : ` ${number(total)}`) + (brief && ` · ${brief}`);
