// The times of the real players, from the game's server (SQLServer play-times.js, GET /times): of each figure how many games
// were finished, by pieces that were missing and by time. Sent at the end of a game (app/play-stats.ts), only with the
// player's yes to the statistics. No page here (tests/play-times.test.mjs).
import { DB_URL } from "./db.js";

/** Fewer games than this say nothing about a figure. */
export const GAMES_MIN = 10;
/** The times are kept in bands, 8 for each doubling of the seconds. */
export const secondsOf = (band: number): number => 2 ** (band / 8);
/** Games finished with a figure (the code of its shape), by pieces missing at the start and band of time: how many. */
export type TimesRow = [code: string, missing: number, band: number, games: number];

/** Seconds for each piece, the median of the games of each figure; only the figures with enough games. */
export function paces(rows: TimesRow[]): Map<string, number> {
  const games = new Map<string, { pace: number; n: number }[]>();
  for (const [code, missing, band, n] of rows) {
    if (!games.has(code)) games.set(code, []);
    games.get(code)!.push({ pace: secondsOf(band) / missing, n });
  }
  const out = new Map<string, number>();
  for (const [code, list] of games) {
    const total = list.reduce((s, g) => s + g.n, 0);
    if (total < GAMES_MIN) continue;
    let before = 0;
    out.set(code, list.sort((a, b) => a.pace - b.pace).find((g) => (before += g.n) >= total / 2)!.pace);
  }
  return out;
}

const isRow = (r: unknown): r is TimesRow => Array.isArray(r) && r.length === 4 && typeof r[0] === "string" && r.slice(1).every(Number.isInteger) && r[1] > 0 && r[3] > 0;
/** Never throws: without an answer there are no times. */
export async function loadPaces(): Promise<Map<string, number>> {
  if (DB_URL === "off") return new Map();
  try {
    const r = await fetch(DB_URL + "/times", { signal: AbortSignal.timeout(15000) });
    const { times } = r.ok ? await r.json() : { times: [] };
    return paces(Array.isArray(times) ? times.filter(isRow) : []);
  } catch { return new Map(); }
}

/** A game finished: of the figure with this code, with so many pieces missing at the start. Nothing about who played. */
export async function sendTime(code: string, missing: number, seconds: number): Promise<void> {
  if (DB_URL === "off") return;
  try {
    await fetch(DB_URL + "/times", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, missing, seconds }),
      keepalive: true, credentials: "omit", signal: AbortSignal.timeout(15000),
    });
  } catch { /* one time less */ }
}
