// The solutions of a figure, looked for in a worker (count-worker.ts): one (findSolution) or as many as
// possible (findSolutions). The search starts over a few times with the placements shuffled: an unlucky start
// can take minutes, another one a few milliseconds; and each start gives solutions unlike the others'.
import { Game, countCovers, key, partialProblem, type Cell, type CoverRows, type Level, type Solution } from "./game.js";
import type { CountAnswer, CountRequest } from "./count-worker.js";

/** found: a solution. none: surely there is none. unknown: the search was too long. */
export type SearchResult = { state: "found"; solution: Solution } | { state: "none" | "unknown" };
/** all: every solution there is. max: as many as asked for. time: the time is over, there may be others. */
export type SolutionsEnd = "all" | "max" | "time";
/** A search going on; stop() ends it, and its result never comes. */
export interface Search<R = SearchResult> { result: Promise<R>; stop: () => void }

/** Search steps of each start: short ones first, then longer ones (about half a minute in all). */
const STARTS = [50000, 50000, 100000, 100000, 200000, 200000, 400000, 400000, 800000, 800000];
/** Search steps of the first start of findSolutions (under a second); each start has twice those of the one before. */
const FIRST_START = 200000;

function shuffled<T>(list: T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** One start: how far it goes, and who gets the solutions as they are found. */
interface Start { maxNodes: number; limit: number; onFound: (list: Solution[]) => void }

/** The search of one figure, ready to start as many times as needed. */
function openSolver(level: Level, cells: Cell[]) {
  const game = new Game(level, { name: "", level: 0, solutions: 0, cells, solution: null });
  const { rows, ncol, meta } = partialProblem(game, []);
  let worker: Worker | null = null;
  try { worker = new Worker(new URL("./count-worker.js", import.meta.url), { type: "module" }); } catch { /* on the page, below */ }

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
  return {
    inWorker: !!worker,
    /** Starts from a new shuffle; true if it went through everything. */
    start({ maxNodes, limit, onFound }: Start): Promise<boolean> {
      const order = shuffled(rows.map((_, i) => i)), list: CoverRows = order.map((i) => rows[i]);
      const tell = (found: number[][]) => { if (found.length) onFound(found.map((used) => read(used.map((i) => order[i])))); };
      const w = worker;
      if (!w) { // no module workers: a shorter search on the page
        const all: number[][] = [], { complete } = countCovers(list, ncol, { maxNodes: maxNodes / 10, limit, all });
        tell(all);
        return Promise.resolve(complete);
      }
      return new Promise((resolve) => {
        w.onmessage = (e: MessageEvent<CountAnswer>) => {
          tell(e.data.found ?? []);
          if (e.data.done) resolve(!!e.data.complete);
        };
        w.onerror = () => resolve(false);
        w.postMessage({ id: 0, rows: list, ncol, maxNodes, limit, all: true } satisfies CountRequest);
      });
    },
    close: () => worker?.terminate(),
  };
}

/** Whether a figure can be made, with one of its solutions. */
export function findSolution(level: Level, cells: Cell[]): Search {
  const solver = openSolver(level, cells);
  let stopped = false;
  const run = async (): Promise<SearchResult> => {
    for (const maxNodes of STARTS) {
      if (stopped) break;
      const found: Solution[] = [];
      const complete = await solver.start({ maxNodes, limit: 1, onFound: (list) => found.push(...list) });
      if (found.length) return { state: "found", solution: found[0] };
      if (complete) return { state: "none" };
    }
    return { state: "unknown" };
  };
  return { result: run().finally(solver.close), stop: () => { stopped = true; solver.close(); } };
}

/** The same text for the same solution, whatever the order of its pieces and cells. */
const solutionKey = (s: Solution): string => Object.keys(s).sort().map((n) => n + ":" + s[n].map(key).sort().join(" ")).join("|");

/** Looks for up to `max` different solutions, for `seconds` at most; onFound gets the new ones as they come. */
export function findSolutions(level: Level, cells: Cell[], { max, seconds, onFound }: { max: number; seconds: number; onFound: (list: Solution[]) => void }): Search<SolutionsEnd> {
  const solver = openSolver(level, cells), seen = new Set<string>();
  let stopped = false, timer: ReturnType<typeof setTimeout>;
  const add = (list: Solution[]) => {
    const fresh = list.filter((s) => {
      const k = solutionKey(s);
      return !stopped && seen.size < max && !seen.has(k) && !!seen.add(k);
    });
    if (fresh.length) onFound(fresh);
  };
  const run = async (): Promise<SolutionsEnd> => {
    for (let maxNodes = FIRST_START; ; maxNodes *= 2) {
      const complete = await solver.start({ maxNodes, limit: max, onFound: add });
      if (seen.size >= max) return "max";
      if (complete) return "all";
      if (!solver.inWorker) return "time"; // the page cannot wait longer
    }
  };
  const timeOver = new Promise<SolutionsEnd>((resolve) => { timer = setTimeout(() => resolve("time"), seconds * 1000); });
  const close = () => { stopped = true; clearTimeout(timer); solver.close(); };
  return { result: Promise.race([run(), timeOver]).finally(close), stop: close };
}
