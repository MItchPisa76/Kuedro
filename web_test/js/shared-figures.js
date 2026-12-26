// The figures of all the players, on the game's server (SQLServer figures.js): GET and POST /figures, and their
// solutions: GET and POST /figures/solutions, and /figures/search to share out the search of them.
// Without the server (or with ?db=off) the figures stay in this browser: nothing here ever throws, but for figureSolutions.
import { DB_URL } from "./db.js?v=9cd6f2fb10";
import { loadFigures, markSent } from "./figures.js?v=9cd6f2fb10";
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
/** With JSON: the answer, its status alone when refused, or null if there is none. */
async function post(page, body, method = "POST") {
    if (DB_URL === "off")
        return null;
    try {
        const r = await fetch(URL_FIGURES + page, {
            method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
        });
        return r.ok ? (await r.json()) : r.status;
    }
    catch {
        return null;
    }
}
/** Adds solutions (texts, 1000 at most) to a figure of the server; how many new ones it had no room for, or null if they did not go. */
export async function sendSolutions(code, solutions) {
    const answer = await post("/solutions", { code, solutions });
    return answer && typeof answer === "object" ? answer.dropped ?? 0 : null;
}
/** The solutions of a figure on the server: how many, and some of them (texts) starting at an index. Throws without an answer. */
export async function figureSolutions(code, from) {
    if (DB_URL === "off")
        throw new Error("no database");
    const r = await fetch(`${URL_FIGURES}/solutions?${new URLSearchParams({ code, from: String(from) })}`, { signal: AbortSignal.timeout(8000) });
    const answer = r.ok ? (await r.json()) : null;
    if (!(answer && answer.total >= 0 && Array.isArray(answer.solutions)))
        throw new Error("no solutions page");
    return answer;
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
/** Changes its level or its author, for everyone: how it is now, or null if it did not go. */
export async function changeGoal(code, change) {
    const answer = await post("/goal", { code, ...change }, "PUT");
    return answer && typeof answer === "object" ? answer.goal : null;
}
/** Tells how far the parts of this computer got, and takes others up to `take` in all (0: gives them back); "old": a newer page began this search; null: no answer. */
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
