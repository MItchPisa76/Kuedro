// Counts the solutions still possible, away from the page so the game stays smooth.
// Message in: {id, rows, ncol, maxNodes, limit}. Messages out: {id, count, done, complete}.
import { countCovers, type CoverRows } from "./game.js";

/** The message the page sends (see countSolutions and the hint worker in app.ts). */
export interface CountRequest { id: number; rows: CoverRows; ncol: number; maxNodes?: number; limit?: number; keep?: boolean }

// this file runs in a worker: `self` is its global scope, not a window
const worker = self as unknown as { onmessage: ((e: MessageEvent<CountRequest>) => void) | null; postMessage(m: unknown): void };

worker.onmessage = (e) => {
  const { id, rows, ncol, maxNodes, limit, keep } = e.data;
  const res = countCovers(rows, ncol, {
    maxNodes,
    keep: !!keep,
    limit: limit || Infinity,
    onProgress: (count: number) => worker.postMessage({ id, count, done: false }),
  });
  worker.postMessage({ id, count: res.count, done: true, complete: res.complete, first: res.first });
};
