// The figures of all the players, on the game's server (SQLServer figures.js): GET and POST /figures, and their
// solutions: POST /figures/solutions, and /figures/search to share out the search of them.
// Without the server (or with ?db=off) the figures stay in this browser: nothing here ever throws.
import { DB_URL } from "./db.js?v=4bbf27768a";
import { loadFigures, markSent } from "./figures.js?v=4bbf27768a";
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
/** Sends a figure to the server, for everyone; true if it is there. */
export async function sendFigure({ title, code, solution }) {
    if (DB_URL === "off")
        return false;
    try {
        // keepalive: it goes through even if the page is left at once («Gioca»)
        const r = await fetch(URL_FIGURES, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, code, solution }),
            keepalive: true, signal: AbortSignal.timeout(15000),
        });
        if (r.ok)
            markSent(code);
        return r.ok;
    }
    catch {
        return false;
    }
}
/** POST with JSON: the answer, its status alone when refused, or null if there is none. */
async function post(page, body) {
    if (DB_URL === "off")
        return null;
    try {
        const r = await fetch(URL_FIGURES + page, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
        });
        return r.ok ? (await r.json()) : r.status;
    }
    catch {
        return null;
    }
}
/** Adds solutions (texts, 1000 at most) to a figure of the server; how many it has now, or null if they did not go. */
export async function sendSolutions(code, solutions) {
    const answer = await post("/solutions", { code, solutions });
    return answer && typeof answer === "object" ? answer.total : null;
}
/** Gives back the parts worked on and takes others; "old": a newer page began this search; null: no answer. */
export async function exchangeWork(request) {
    const answer = await post("/search", request);
    if (answer === 409)
        return "old";
    return answer && typeof answer === "object" ? answer : null;
}
/** The figures saved while the server did not answer: sent now. Stops at the first that does not go. */
export async function sendUnsent() {
    for (const f of loadFigures())
        if (!f.sent && !(await sendFigure(f)))
            return;
}
