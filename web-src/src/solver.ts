// Finds one solution of a figure, in a worker (count-worker.ts). The search starts over a few times with
// the placements shuffled: an unlucky start can take minutes, another one a few milliseconds.
import { Game, countCovers, partialProblem, type Cell, type CoverRows, type Level, type Solution } from "./game.js";

/** found: a solution. none: surely there is none. unknown: the search was too long. */
export type SearchResult = { state: "found"; solution: Solution } | { state: "none" | "unknown" };
/** A search going on; stop() ends it, and its result never comes. */
export interface Search { result: Promise<SearchResult>; stop: () => void }

/** Search steps of each start: short ones first, then longer ones (about half a minute in all). */
const STARTS = [50000, 50000, 100000, 100000, 200000, 200000, 400000, 400000, 800000, 800000];

function shuffled<T>(list: T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** What one start gives: the rows of a solution, if any, and whether it went through everything. */
interface Tried { first?: number[] | null; complete: boolean }

export function findSolution(level: Level, cells: Cell[]): Search {
  const game = new Game(level, { name: "", level: 0, solutions: 0, cells, solution: null });
  const { rows, ncol, meta } = partialProblem(game, []);
  let worker: Worker | null = null, stopped = false;
  try { worker = new Worker(new URL("./count-worker.js", import.meta.url), { type: "module" }); } catch { /* on the page, below */ }

  const attempt = (list: CoverRows, maxNodes: number): Promise<Tried> => {
    const w = worker;
    // no module workers: a shorter search on the page
    if (!w) return Promise.resolve(countCovers(list, ncol, { maxNodes: maxNodes / 10, limit: 1, keep: true }));
    return new Promise((resolve) => {
      w.onmessage = (e: MessageEvent<Tried & { done: boolean }>) => { if (e.data.done) resolve(e.data); };
      w.onerror = () => resolve({ complete: false });
      w.postMessage({ id: 0, rows: list, ncol, maxNodes, limit: 1, keep: true });
    });
  };
  /** The solution made of these rows: the cells of each piece. */
  const read = (used: number[]): Solution => {
    const sol: Solution = {};
    for (const r of used) {
      const { pi, pos, rot, formIndex } = meta[r], p = game.pieces[pi];
      if (p.forms && formIndex !== null) p.setCells(p.forms[formIndex].cells);
      sol[p.isJolly ? "J" : p.name] = p.worldCells(pos, rot);
    }
    return sol;
  };
  const run = async (): Promise<SearchResult> => {
    for (const steps of STARTS) {
      if (stopped) break;
      const order = shuffled(rows.map((_, i) => i));
      const { first, complete } = await attempt(order.map((i) => rows[i]), steps);
      if (first) return { state: "found", solution: read(first.map((i) => order[i])) };
      if (complete) return { state: "none" };
    }
    return { state: "unknown" };
  };
  return {
    result: run().finally(() => worker?.terminate()),
    stop: () => { stopped = true; worker?.terminate(); },
  };
}
