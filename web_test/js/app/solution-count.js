// How many solutions are still possible.
import { countCovers, countSql, coverProblem, placedHashes } from "../game.js?v=6295334295";
import { dbQuery, firstNumber } from "../db.js?v=6295334295";
import { t } from "./language.js?v=6295334295";
import { settings } from "./settings.js?v=6295334295";
import { game, goal } from "./current-game.js?v=6295334295";
import { ui } from "./ui.js?v=6295334295";
import { fmt } from "./goal-menu.js?v=6295334295";
import { dbCounts } from "./challenge.js?v=6295334295";
import { state } from "./state.js?v=6295334295";
import { provide } from "./links.js?v=6295334295";
// Counted in a worker (Unity: notifyMaxHints, the count of stored solutions with the pieces placed).
// Here every solution counts, with any jolly form: the database holds only part of them.
const COUNT_STEPS = 2500000; // search steps before giving up: then "più di N"
let counter = null, countId = 0, countTimer;
function showCount(text, cls = "") {
    ui.solCount.textContent = text;
    ui.solCount.className = "chip solcount " + cls;
}
export function countSolutions() {
    const k = game.pieces.map((p) => (p.onBoard && p.state === "ok" ? p.formIndex + ":" + p.worldCells().join(";") : "-")).join("|");
    if (!settings.solCount) {
        ui.solCount.classList.add("hidden");
        state.countKey = "";
        return;
    }
    ui.solCount.classList.remove("hidden");
    if (k === state.countKey)
        return;
    state.countKey = k;
    clearTimeout(countTimer);
    if (counter) {
        counter.terminate();
        counter = null;
    }
    if (game.solved) {
        ui.solCount.classList.add("hidden");
        return;
    }
    // from the database (default): its solutions that hold the pieces placed; on the device only if asked
    if (!settings.solLocal && goal && goal.ids) {
        countFromDb();
        return;
    }
    countLocal();
}
/**
 * Counts on the device every solution that keeps the pieces placed right. note: added to the text,
 * e.g. when the database has none of them (it holds only part of the solutions).
 */
function countLocal(note = "") {
    showCount(t("Soluzioni possibili: conto…"), "solcount--busy");
    const id = ++countId;
    countTimer = setTimeout(() => {
        if (id !== countId)
            return;
        const { rows, ncol } = coverProblem(game);
        const done = (count, complete) => {
            if (id !== countId)
                return;
            if (!complete)
                showCount(t("Soluzioni possibili: più di {n}", { n: fmt(count) }) + note);
            else if (count === 0)
                showCount(t("Nessuna soluzione: togli un pezzo"), "solcount--none");
            else
                showCount(t("Soluzioni possibili: {n}", { n: fmt(count) }) + note, count === 1 ? "solcount--one" : "");
        };
        try {
            counter = new Worker(new URL("../count-worker.js?v=6295334295", import.meta.url), { type: "module" });
            counter.onmessage = (e) => {
                const m = e.data;
                if (m.id !== countId)
                    return;
                if (m.done) {
                    done(m.count, m.complete);
                    counter?.terminate();
                    counter = null;
                }
                else
                    showCount(t("Soluzioni possibili: almeno {n}…", { n: fmt(m.count) }), "solcount--busy");
            };
            counter.onerror = () => { counter = null; showCount(t("Soluzioni possibili: {n}", { n: "-" })); };
            counter.postMessage({ id, rows, ncol, maxNodes: COUNT_STEPS });
        }
        catch {
            // no module workers: count a little on the page instead
            const r = countCovers(rows, ncol, { maxNodes: 200000 });
            done(r.count, r.complete);
        }
    }, 250);
}
// The database's count for the pieces placed right (Unity: RequestTargetSolutionPreviewGhost): one
// query a board, kept; a server not answering is asked again only after a while.
let dbDownUntil = 0;
function countFromDb() {
    const sql = countSql(goal.name, placedHashes(game));
    const id = ++countId;
    const show = (n) => {
        if (id !== countId)
            return;
        // the database holds only part of the solutions: none there does not mean none at all
        if (n === 0)
            countLocal(" " + t("(nessuna nel database)"));
        else
            showCount(t("Soluzioni nel database: {n}", { n: fmt(n) }), n === 1 ? "solcount--one" : "");
    };
    const down = () => { if (id === countId)
        showCount(t("Soluzioni nel database: non raggiungibile"), "solcount--busy"); };
    if (dbCounts.has(sql)) {
        show(dbCounts.get(sql));
        return;
    }
    if (Date.now() < dbDownUntil) {
        down();
        state.countKey = "";
        return;
    }
    showCount(t("Soluzioni nel database: chiedo…"), "solcount--busy");
    countTimer = setTimeout(async () => {
        if (id !== countId)
            return;
        try {
            const n = firstNumber(await dbQuery(sql));
            if (!(n >= 0))
                throw new Error("no count");
            dbCounts.set(sql, n);
            show(n);
        }
        catch {
            dbDownUntil = Date.now() + 30000;
            if (id === countId)
                state.countKey = ""; // asked again at the next move, once the wait is over
            down();
        }
    }, 300);
}
provide({ countSolutions });
