// The solutions of the figures in every table of the database: how many, and whether they are all there.
// Only questions to the server and rules, no page (tests/search-coverage.test.mjs); shown on the cards of the menu
// (app/goal-menu.ts) and in the list of figures of build.html (build.ts).
import { SEARCH_VERSION } from "./cover-search.js?v=667968f873";
import { dbQuery, textOfHex } from "./db.js?v=667968f873";
import { shapeCode, shapeCodeOf } from "./figures.js?v=667968f873";
import { SOURCE_NAMES, newGoals } from "./goal-sources.js?v=667968f873";
import { locale, t } from "./i18n.js?v=667968f873";
import { newTotals } from "./solutions-db.js?v=667968f873";
/** goalsNT_stats.finished, by its number: redo = the last check found fewer solutions than the search did, or wrong ones. */
const STATES = ["open", "done", "checking", "redo"];
const SHARE = "MIN(1.0, COALESCE((SELECT SUM(share * weight) FROM goalsNT_part WHERE goalsNT_part.goal = goalsNT_stats.goal), 0) / MAX(parts, 1))";
const NEW_SQL = `SELECT hex(goal) AS goal, version, finished, found, CASE WHEN finished THEN 1 ELSE ${SHARE} END AS share FROM goalsNT_stats`;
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
/** Every table, also one the menu does not read the figures from: it may have solutions of theirs. Never throws. */
export async function loadSearches() {
    return { goalsNT: await newSearches().catch(() => null) };
}
const noAnswer = () => ({ is: "error", brief: t("errore"), why: t("errore: il database non risponde o la tabella non si legge") });
const never = () => ({ is: "open", brief: t("incompleto?"), why: t("ricerca delle soluzioni mai avviata, non si sa se sono tutte") });
const number = (n) => n.toLocaleString(locale());
/** "37%": never 100% before the end. */
export const percent = (share) => `${Math.min(99.9, Math.floor(share * 1000) / 10).toLocaleString(locale())}%`;
function ofSearch(s, version) {
    if (!s || (!s.version && !s.share))
        return never();
    if (s.version < version)
        return { is: "open", brief: t("da rifare"), why: t("ricerca da rifare con il metodo nuovo") };
    switch (s.state) {
        case "done": return { is: "done", share: 1, brief: "", why: t("ricerca delle soluzioni completata") };
        case "checking": return { is: "checking", share: 1, brief: t("in riflessione"), why: t("ricerca finita, il server sta facendo il controllo finale") };
        case "redo": return { is: "error", brief: t("da rifare"), why: t("il controllo finale ha trovato soluzioni mancanti o sbagliate: ricerca da rifare") };
        default: return { is: "open", share: s.share, brief: percent(s.share), why: t("ricerca delle soluzioni non completata, esplorato {share}", { share: percent(s.share) }) };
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
        return list ? ofSearch(list.get(shapeCodeOf(goal)), origin === "goalsNT" ? SEARCH_VERSION : 0) : noAnswer();
    }
    // `goals`: its table (solutions) says nothing of a search. The one done from build.html on the same shape knows how many there are
    if (!answered && (!total || !searches.goalsNT))
        return noAnswer();
    const s = searches.goalsNT?.get(shapeCodeOf(goal));
    if (s?.state !== "done" || s.version < SEARCH_VERSION || !s.found)
        return { is: "open", brief: t("incompleto?"), why: t("non si sa se le soluzioni sono tutte: la ricerca di «Crea una figura» non è completata") };
    return total >= s.found ? { is: "done", share: 1, brief: "", why: t("le soluzioni ci sono tutte") }
        : { is: "open", share: total / s.found, brief: percent(total / s.found), why: t("ci sono {n} soluzioni su {all}, il {share}", { n: number(total), all: number(s.found), share: percent(total / s.found) }) };
}
/** First the table the figure comes from, then every other one that has solutions of the same shape. */
export function tableStates(goal, origin, unity, searches) {
    const totalIn = (table) => {
        if (table === "goals")
            return unity.answered || unity.total ? unity.total : null;
        const list = table === "goalsNT" ? searches?.goalsNT : null;
        return list ? list.get(shapeCodeOf(goal))?.found ?? 0 : null;
    };
    const tables = [origin, ...SOURCE_NAMES.filter((t) => t !== origin && totalIn(t))];
    return tables.map((table) => ({ table, total: totalIn(table), ...coverageOf(goal, table, unity, searches) }));
}
/** "goalsNT 12.345 · 40%" */
export const stateText = ({ table, total, brief }) => table + (total === null ? "" : ` ${number(total)}`) + (brief && ` · ${brief}`);
