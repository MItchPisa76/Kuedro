// The figures of all the players, on the game's server (SQLServer figures.js): GET and POST /figures, and their
// solutions: GET and POST /figures/solutions, and /figures/search to share out the search of them.
// Without the server (or with ?db=off) the figures stay in this browser: nothing here ever throws, but for figureSolutions.
import { DB_URL } from "./db.js";
import type { Tally } from "./solution-tally.js";
import { loadFigures, markSent, type CustomFigure } from "./figures.js";

const URL_FIGURES = DB_URL + "/figures";

/** The newest figures of the server, or [] when it does not answer. */
export async function sharedFigures(): Promise<CustomFigure[]> {
  if (DB_URL === "off") return [];
  try {
    const r = await fetch(URL_FIGURES, { signal: AbortSignal.timeout(15000) });
    const list: unknown = r.ok ? await r.json() : [];
    return Array.isArray(list) ? list.filter((f) => f && typeof f.code === "string" && typeof f.title === "string") : [];
  } catch { return []; }
}

/** Sends a figure to the server, for everyone; true if it is there. */
export async function sendFigure({ title, code, solution }: CustomFigure): Promise<boolean> {
  if (DB_URL === "off") return false;
  try {
    // keepalive: it goes through even if the page is left at once («Gioca»)
    const r = await fetch(URL_FIGURES, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, code, solution }),
      keepalive: true, signal: AbortSignal.timeout(15000),
    });
    if (r.ok) markSent(code);
    return r.ok;
  } catch { return false; }
}

/** With JSON: the answer, its status alone when refused, or null if there is none. */
async function post<T>(page: string, body: unknown, method = "POST"): Promise<T | number | null> {
  if (DB_URL === "off") return null;
  try {
    const r = await fetch(URL_FIGURES + page, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
    });
    return r.ok ? ((await r.json()) as T) : r.status;
  } catch { return null; }
}

/** Adds solutions (texts, 1000 at most) to a figure of the server; how many new ones it had no room for, or null if they did not go. */
export async function sendSolutions(code: string, solutions: string[]): Promise<number | null> {
  const answer = await post<{ total: number; dropped?: number }>("/solutions", { code, solutions });
  return answer && typeof answer === "object" ? answer.dropped ?? 0 : null;
}

/** The solutions of a figure on the server: how many, and some of them (texts) starting at an index. Throws without an answer. */
export async function figureSolutions(code: string, from: number): Promise<{ total: number; solutions: string[] }> {
  if (DB_URL === "off") throw new Error("no database");
  const r = await fetch(`${URL_FIGURES}/solutions?${new URLSearchParams({ code, from: String(from) })}`, { signal: AbortSignal.timeout(8000) });
  const answer = r.ok ? ((await r.json()) as { total: number; solutions: string[] }) : null;
  if (!(answer && answer.total >= 0 && Array.isArray(answer.solutions))) throw new Error("no solutions page");
  return answer;
}

const levelIn = (answer: unknown): number | null => {
  const level = (answer as { level?: unknown } | null)?.level;
  return typeof level === "number" ? level : null;
};
/** The level of a figure (server's table goalsNT), or null: not there, or no answer. */
export async function figureLevel(code: string): Promise<number | null> {
  if (DB_URL === "off") return null;
  try {
    const r = await fetch(`${URL_FIGURES}/level?${new URLSearchParams({ code })}`, { signal: AbortSignal.timeout(15000) });
    return r.ok ? levelIn(await r.json()) : null;
  } catch { return null; }
}
/** Changes it, for everyone: the level now, or null if it did not go. */
export const setFigureLevel = async (code: string, level: number): Promise<number | null> => levelIn(await post("/level", { code, level }, "PUT"));

/** A part of a search to work on, and where to go on from (cover-search.ts). */
export interface WorkPart { part: number; prefix: string; at: string | null }
/** A part cut in smaller ones, each `weight` times as big (cover-search.ts split). */
export interface PartSplit { weight: number; parts: { prefix: string; at: string | null; share: number }[] }
/** How far a part got; nodes: the steps made now; split: what to put in its place;
 * tally: the solutions found now; ms: the time it took one processor. */
export interface PartReport { part: number; at: string | null; share: number; nodes: number; done: boolean; split?: PartSplit; tally: Tally & { ms: number } }
/**
 * A search as the server knows it: how much is done (share: 0 to 1) and by how many computers at this moment.
 * busy: the parts somebody is working on (a server not updated does not say). solutions: the ones found; saved: the ones it keeps, fewer when it is full (a server not updated does not say, and stops there).
 * atLeast: some more were found, before the server counted them. stats: of all the solutions and the time of all the processors;
 * null: the search began before they were kept, undefined: a server not updated.
 */
export interface SearchState { parts: number; done: number; busy?: number; share: number; finished: boolean; workers: number; nodes: number; solutions: number; saved?: number; atLeast?: boolean; full: boolean; stats?: (Tally & { ms: number | null }) | null }
/** extra: the solutions found in these parts that the server had no room for: they are only counted. restart: from the beginning,
 * if the search has no statistics. tally: the solutions the server keeps of a finished search that has none. */
export interface WorkRequest { code: string; version: number; worker: string; take: number; report: PartReport[]; extra: number; plan?: string[]; restart?: boolean; tally?: Tally }

/** Tells how far the parts of this computer got, and takes others up to `take` in all (0: gives them back); "old": a newer page began this search; null: no answer. */
export async function exchangeWork(request: WorkRequest): Promise<{ state: SearchState; work: WorkPart[] } | { needPlan: true } | "old" | null> {
  const answer = await post<{ state: SearchState; work: WorkPart[] } | { needPlan: true }>("/search", request);
  if (answer === 409) return "old";
  return answer && typeof answer === "object" ? answer : null;
}

/** The figures saved while the server did not answer: sent now. Stops at the first that does not go. */
export async function sendUnsent(): Promise<void> {
  for (const f of loadFigures()) if (!f.sent && !(await sendFigure(f))) return;
}
