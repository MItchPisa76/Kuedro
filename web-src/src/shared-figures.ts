// The figures of all the players, on the game's server (SQLServer figures.js): GET and POST /figures, and their
// solutions: GET and POST /figures/solutions, and /figures/search to share out the search of them.
// Without the server (or with ?db=off) the figures stay in this browser: nothing here ever throws.
import { DB_URL } from "./db.js";
import type { Found } from "./search-worker.js";
import type { Tally } from "./solution-tally.js";
import { loadFigures, markPrintSent, markSent, type CustomFigure } from "./figures.js";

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

/** A figure as the server took it: its name and its code there. outdated: it left there the figure this one is instead of. */
export interface SentFigure { name: string; code: string; outdated: boolean }
/**
 * Sends a figure to the server, for everyone; null if it did not go. One already there keeps its name, unless rename.
 * fresh and replaces: see CustomFigure.
 */
export async function sendFigure({ title, code, solution, fresh, replaces = [] }: CustomFigure, rename = false): Promise<SentFigure | null> {
  if (DB_URL === "off") return null;
  try {
    for (const before of [...replaces, undefined]) {
      // keepalive: it goes through even if the page is left at once («Gioca»)
      const r = await fetch(URL_FIGURES, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, code, solution, rename, fresh, replaces: before }),
        keepalive: true, signal: AbortSignal.timeout(15000),
      });
      if (before && (r.status === 404 || r.status === 403)) continue; // it never had that one, or it is of the game
      if (!r.ok) return null;
      const { name = title, code: given = code, replaced } = (await r.json()) as { name?: string; code?: string; replaced?: boolean }; // a server not updated does not say
      markSent(code, name, given);
      return { name, code: given, outdated: !!before && !replaced };
    }
  } catch { /* no answer */ }
  return null;
}

/** With JSON: the answer, its status alone when refused, or null if there is none. */
async function post<T>(page: string, body: unknown, method = "POST"): Promise<T | number | null> {
  if (DB_URL === "off") return null;
  try {
    const r = await fetch(URL_FIGURES + page, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000), // it answers one at a time
    });
    return r.ok ? ((await r.json()) as T) : r.status;
  } catch { return null; }
}

/** Adds solutions (no more than the server takes at a time: SearchState.batch) to a figure of the server; how many it has now, and how many new ones it had no room for; or null if they did not go. */
export async function sendSolutions(code: string, solutions: Found[]): Promise<{ total: number; dropped: number } | null> {
  const answer = await post<{ total: number; dropped?: number }>("/solutions", { code, solutions: solutions.map((s) => s.text), jolly: solutions.map((s) => s.jolly) });
  return answer && typeof answer === "object" ? { total: answer.total, dropped: answer.dropped ?? 0 } : null;
}

/** Takes the solutions of a figure and its search off the server: how many they were, or null if it did not go. */
export async function resetSolutions(code: string): Promise<number | null> {
  const answer = await post<{ removed: number }>(`/solutions?${new URLSearchParams({ code })}`, undefined, "DELETE");
  return answer && typeof answer === "object" ? answer.removed : null;
}

/** What the server's table goalsNT says of a figure, besides its shape. created: seconds; opts: its fixed options, by name (a server not updated does not say). */
export interface GoalInfo { id: number; level: number | null; author: string; created: number; opts?: Record<string, unknown> }
/** That of a figure, or null: not there, or no answer. */
export async function figureGoal(code: string): Promise<GoalInfo | null> {
  if (DB_URL === "off") return null;
  try {
    const r = await fetch(`${URL_FIGURES}/goal?${new URLSearchParams({ code })}`, { signal: AbortSignal.timeout(15000) });
    return r.ok ? ((await r.json()) as { goal: GoalInfo | null }).goal : null;
  } catch { return null; }
}
/** Changes its level, its author or some of its options (null takes one off), for everyone: how it is now, or null if it did not go. */
export async function changeGoal(code: string, change: Partial<Pick<GoalInfo, "level" | "author" | "opts">>): Promise<GoalInfo | null> {
  const answer = await post<{ goal: GoalInfo | null }>("/goal", { code, ...change }, "PUT");
  return answer && typeof answer === "object" ? answer.goal : null;
}

/** Sends the print of a figure that is on the server ("" takes it off), for everyone; false if it did not take it: no answer, or not updated. */
export async function sendPrint(code: string, print: string): Promise<boolean> {
  const { opts } = (await changeGoal(code, { opts: { print: print || null } })) ?? {}, taken = !!opts && (opts.print ?? "") === print;
  if (taken) markPrintSent(code, print);
  return taken;
}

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
 * batch: how many solutions it takes at a time. jolly: how many of the saved ones for each shape of the jolly (jolly-shapes.ts; "": not noted, a server not updated does not say).
 * check: once everything was searched the server reads all the solutions again (running, checked: how much of them, 0 to 1),
 * then it is ready, or failed if some are missing, and the search is to be done again; a server not updated does not say.
 * stats: of the solutions with a shape the jolly has and the time of all the processors;
 * null: an older page took part and did not tell them, undefined: a server not updated.
 */
export interface SearchState { parts: number; done: number; busy?: number; share: number; finished: boolean; workers: number; nodes: number; solutions: number; saved?: number; full: boolean; jolly?: Record<string, number>; batch?: number; check?: "running" | "ready" | "failed"; checked?: number; stats?: (Tally & { ms: number | null }) | null }
/** extra: the solutions found in these parts that the server had no room for: they are only counted. */
export interface WorkRequest { code: string; version: number; worker: string; take: number; report: PartReport[]; extra: number; plan?: string[]; strategy?: string }

/** No search of this version there: the parts are to be told. jolly: as in SearchState. */
export interface NeedPlan { needPlan: true; jolly?: Record<string, number> }
/** Tells how far the parts of this computer got, and takes others up to `take` in all (0: gives them back); "old": a newer page began this search; null: no answer. */
export async function exchangeWork(request: WorkRequest): Promise<{ state: SearchState; work: WorkPart[] } | NeedPlan | "old" | null> {
  const answer = await post<{ state: SearchState; work: WorkPart[] } | NeedPlan>("/search", request);
  if (answer === 409) return "old";
  return answer && typeof answer === "object" ? answer : null;
}

/** The figures and the prints saved while the server did not take them: sent now. Stops at the first that does not go. */
export async function sendUnsent(): Promise<void> {
  for (const f of loadFigures()) {
    const sent = f.sent ? f : await sendFigure(f);
    if (!sent) return;
    if ((f.print ?? "") !== (f.printSent ?? "") && !(await sendPrint(sent.code, f.print ?? ""))) return;
  }
}

/** Gives back the parts of a page that is closing: sent also if the page is gone, nobody waits for the answer. */
export function freeWork(request: WorkRequest): void {
  if (DB_URL === "off") return;
  fetch(URL_FIGURES + "/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request), keepalive: true }).catch(() => {});
}
