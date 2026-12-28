// What is inside a range of a search, for the page /stats: its solutions one after the other, and where there are none the try that
// got furthest. Nothing is asked to the server: the same search is run again here, by the worker of «Trova le soluzioni», a
// short go at a time, so that the range wanted can change at any moment. What was found is kept.
import { decodeFigure, solutionOf } from "./figures.js";
import type { Piece } from "./figure-search.js";
import { isJollys } from "./jolly-shapes.js";
import type { SearchAnswer } from "./search-worker.js";
import { openWorker } from "./solutions-search.js";

/** Milliseconds: a go of the worker, and how long to look for one more solution before giving up. */
const GO = 60, PATIENCE = 8000;

/** What is known of a range. solutions: all the pieces of each one. deepest: the most pieces put together, those of the range first. */
export interface Explored { solutions: Piece[][]; deepest: Piece[]; finished: boolean; gaveUp: boolean }
interface State extends Explored { at: string | null }
type End = Extract<SearchAnswer, { type: "end" }>;
/** The part of the worker used here. */
export interface Runner { run: (part: { prefix: string; at: string | null }, most: number, one: boolean, looks: null, ms: number) => Promise<End>; close: () => void }

/** changed: something new is known of the range wanted. */
export function createExplorer(code: string, changed: () => void, worker: Runner = openWorker(code, () => {})) {
  const cells = decodeFigure(code)!, known = new Map<string, State>();
  let wanted: { prefix: string; solutions: number; spent: number } | null = null, busy = false, closed = false;

  async function work(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      while (wanted && !closed) {
        const target = wanted, s = known.get(target.prefix)!;
        if (s.finished || s.solutions.length >= target.solutions) break;
        if ((s.gaveUp = target.spent >= PATIENCE)) { changed(); break; }
        const end = await worker.run({ prefix: target.prefix, at: s.at }, 1, true, null, GO);
        if (closed) return;
        target.spent += GO;
        s.at = end.at;
        s.finished = end.at === null;
        const before = s.solutions.length;
        if (end.deepest.length > s.deepest.length) s.deepest = end.deepest;
        for (const { text, jolly } of end.solutions)
          if (isJollys(jolly)) s.solutions.push(Object.entries(solutionOf(text, cells)).map(([name, its]) => ({ name, cells: its })));
        if (s.solutions.length > before) target.spent = 0;
        if (wanted === target) changed();
      }
    } catch { wanted = null; } // the worker did not start: the pieces of the range are shown all the same
    busy = false;
  }
  return {
    /** Looks in this range until so many of its solutions are known; the range wanted before is left where it is. */
    want(prefix: string, solutions = 1): void {
      if (wanted?.prefix === prefix && wanted.solutions === solutions && !known.get(prefix)!.gaveUp) return;
      if (!known.has(prefix)) known.set(prefix, { solutions: [], deepest: [], finished: false, gaveUp: false, at: null });
      known.get(prefix)!.gaveUp = false;
      wanted = { prefix, solutions, spent: 0 };
      void work();
    },
    /** Stops looking. */
    rest(): void { wanted = null; },
    of: (prefix: string): Explored | undefined => known.get(prefix),
    close(): void { closed = true; worker.close(); },
  };
}
export type Explorer = ReturnType<typeof createExplorer>;
