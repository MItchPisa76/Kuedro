// Counts the solutions still possible, away from the page so the game stays smooth.
// Message in: CountRequest. Messages out: CountAnswer, the last one with done: true.
import { countCovers, type CoverRows } from "./game.js";

/** The message the page sends (see countSolutions and the hint worker in app.ts, and solver.ts). keep: the first solution too; all: all of them, as they are found. */
export interface CountRequest { id: number; rows: CoverRows; ncol: number; maxNodes?: number; limit?: number; keep?: boolean; all?: boolean }
/** found (with all): the solutions since the message before, each the list of its rows. */
export interface CountAnswer { id: number; count: number; done: boolean; complete?: boolean; first?: number[] | null; found?: number[][] }

// this file runs in a worker: `self` is its global scope, not a window
const worker = self as unknown as { onmessage: ((e: MessageEvent<CountRequest>) => void) | null; postMessage(m: CountAnswer): void };

worker.onmessage = (e) => {
  const { id, rows, ncol, maxNodes, limit, keep, all } = e.data;
  const found: number[][] | null = all ? [] : null;
  const news = () => (found ? { found: found.splice(0) } : {});
  const res = countCovers(rows, ncol, {
    maxNodes,
    keep: !!keep,
    limit: limit || Infinity,
    all: found,
    onProgress: (count: number) => worker.postMessage({ id, count, done: false, ...news() }),
  });
  worker.postMessage({ id, count: res.count, done: true, complete: res.complete, first: res.first, ...news() });
};
