// The times of the real players, from the game's server (SQLServer play-times.js, GET /times): of each figure how many games
// were finished, by pieces that were missing and by time. Sent at the end of a game (app/play-stats.ts), only with the
// player's yes to the statistics. No page here (tests/play-times.test.mjs).
import { DB_URL } from "./db.js?v=509fae3741";
/** Fewer games than this say nothing about a figure. */
export const GAMES_MIN = 10;
/** The times are kept in bands, 8 for each doubling of the seconds. */
export const secondsOf = (band) => 2 ** (band / 8);
/** Seconds for each piece, the median of the games of each figure; only the figures with enough games. */
export function paces(rows) {
    const games = new Map();
    for (const [code, missing, band, n] of rows) {
        if (!games.has(code))
            games.set(code, []);
        games.get(code).push({ pace: secondsOf(band) / missing, n });
    }
    const out = new Map();
    for (const [code, list] of games) {
        const total = list.reduce((s, g) => s + g.n, 0);
        if (total < GAMES_MIN)
            continue;
        let before = 0;
        out.set(code, list.sort((a, b) => a.pace - b.pace).find((g) => (before += g.n) >= total / 2).pace);
    }
    return out;
}
const isRow = (r) => Array.isArray(r) && r.length === 4 && typeof r[0] === "string" && r.slice(1).every(Number.isInteger) && r[1] > 0 && r[3] > 0;
/** Never throws: without an answer there are no times. */
export async function loadPaces() {
    if (DB_URL === "off")
        return new Map();
    try {
        const r = await fetch(DB_URL + "/times", { signal: AbortSignal.timeout(15000) });
        const { times } = r.ok ? await r.json() : { times: [] };
        return paces(Array.isArray(times) ? times.filter(isRow) : []);
    }
    catch {
        return new Map();
    }
}
/** A game finished: of the figure with this code, with so many pieces missing at the start. Nothing about who played. */
export async function sendTime(code, missing, seconds) {
    if (DB_URL === "off")
        return;
    try {
        await fetch(DB_URL + "/times", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, missing, seconds }),
            keepalive: true, credentials: "omit", signal: AbortSignal.timeout(15000),
        });
    }
    catch { /* one time less */ }
}
