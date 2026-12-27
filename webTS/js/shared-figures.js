// The figures of all the players, on the game's server (SQLServer figures.js): GET and POST /figures, and their
// solutions: GET and POST /figures/solutions, and /figures/search to share out the search of them.
// Without the server (or with ?db=off) the figures stay in this browser: nothing here ever throws.
import { DB_URL } from "./db.js?v=d586244210";
import { loadFigures, markPrintSent, markSent } from "./figures.js?v=d586244210";
const URL_FIGURES = DB_URL + "/figures";
/** The newest figures of the server, or [] when it does not answer. */
export async function sharedFigures() {
    if (DB_URL === "off")
        return [];
    try {
        const r = await fetch(URL_FIGURES, { signal: AbortSignal.timeout(15000) });
        const list = r.ok ? await r.json() : [];
        return Array.isArray(list) ? list.filter((f) => f && typeof f.code === "string" && typeof f.title === "string") : [];
    }
    catch {
        return [];
    }
}
/**
 * Sends a figure to the server, for everyone; null if it did not go. One already there keeps its name, unless rename.
 * fresh and replaces: see CustomFigure.
 */
export async function sendFigure({ title, code, solution, fresh, replaces = [] }, rename = false) {
    if (DB_URL === "off")
        return null;
    try {
        for (const before of [...replaces, undefined]) {
            // keepalive: it goes through even if the page is left at once («Gioca»)
            const r = await fetch(URL_FIGURES, {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, code, solution, rename, fresh, replaces: before }),
                keepalive: true, signal: AbortSignal.timeout(15000),
            });
            if (before && (r.status === 404 || r.status === 403))
                continue; // it never had that one, or it is of the game
            if (!r.ok)
                return null;
            const { name = title, code: given = code, replaced } = (await r.json()); // a server not updated does not say
            markSent(code, name, given);
            return { name, code: given, outdated: !!before && !replaced };
        }
    }
    catch { /* no answer */ }
    return null;
}
/** With JSON: the answer, its status alone when refused, or null if there is none. */
async function post(page, body, method = "POST") {
    if (DB_URL === "off")
        return null;
    try {
        const r = await fetch(URL_FIGURES + page, {
            method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000), // it answers one at a time
        });
        return r.ok ? (await r.json()) : r.status;
    }
    catch {
        return null;
    }
}
/** Adds solutions (no more than the server takes at a time: SearchState.batch) to a figure of the server; how many it has now, and how many new ones it had no room for; or null if they did not go. */
export async function sendSolutions(code, solutions) {
    const answer = await post("/solutions", { code, solutions: solutions.map((s) => s.text), jolly: solutions.map((s) => s.jolly) });
    return answer && typeof answer === "object" ? { total: answer.total, dropped: answer.dropped ?? 0 } : null;
}
/** Takes the solutions of a figure and its search off the server: how many they were, or null if it did not go. */
export async function resetSolutions(code) {
    const answer = await post(`/solutions?${new URLSearchParams({ code })}`, undefined, "DELETE");
    return answer && typeof answer === "object" ? answer.removed : null;
}
/** That of a figure, or null: not there, or no answer. */
export async function figureGoal(code) {
    if (DB_URL === "off")
        return null;
    try {
        const r = await fetch(`${URL_FIGURES}/goal?${new URLSearchParams({ code })}`, { signal: AbortSignal.timeout(15000) });
        return r.ok ? (await r.json()).goal : null;
    }
    catch {
        return null;
    }
}
/** Changes its level, its author or some of its options (null takes one off), for everyone: how it is now, or null if it did not go. */
export async function changeGoal(code, change) {
    const answer = await post("/goal", { code, ...change }, "PUT");
    return answer && typeof answer === "object" ? answer.goal : null;
}
/** Sends the print of a figure that is on the server ("" takes it off), for everyone; false if it did not take it: no answer, or not updated. */
export async function sendPrint(code, print) {
    const { opts } = (await changeGoal(code, { opts: { print: print || null } })) ?? {}, taken = !!opts && (opts.print ?? "") === print;
    if (taken)
        markPrintSent(code, print);
    return taken;
}
/** Tells how far the parts of this computer got, and takes others up to `take` in all (0: gives them back); "old": a newer page began this search; null: no answer. */
export async function exchangeWork(request) {
    const answer = await post("/search", request);
    if (answer === 409)
        return "old";
    return answer && typeof answer === "object" ? answer : null;
}
/** The figures and the prints saved while the server did not take them: sent now. Stops at the first that does not go. */
export async function sendUnsent() {
    for (const f of loadFigures()) {
        const sent = f.sent ? f : await sendFigure(f);
        if (!sent)
            return;
        if ((f.print ?? "") !== (f.printSent ?? "") && !(await sendPrint(sent.code, f.print ?? "")))
            return;
    }
}
/** Gives back the parts of a page that is closing: sent also if the page is gone, nobody waits for the answer. */
export function freeWork(request) {
    if (DB_URL === "off")
        return;
    fetch(URL_FIGURES + "/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request), keepalive: true }).catch(() => { });
}
