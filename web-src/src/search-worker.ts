// The worker of «Trova le soluzioni» (solutions-search.ts): it runs one part of the search at a time, for a while.
import type { Cell } from "./game.js";
import { LEVEL } from "./level-data.js";
import { decodeFigure } from "./figures.js";
import { pathOf, pathText } from "./cover-search.js";
import { searchOf } from "./figure-search.js";
import { createCounter, noTally, type Tally } from "./solution-tally.js";
import type { PartSplit } from "./shared-figures.js";

/** open: the figure to work on (answer: plans, the parts of each version: figure-search.ts). run: goes on with a part for `ms` (answers: look, if `watch`, then end). split: cuts what is left of a part (answer: split). */
export type SearchRequest = { type: "open"; code: string } | { type: "run"; prefix: string; at: string | null; ms: number; watch: boolean } | { type: "split"; prefix: string; at: string };
/** A piece the search has placed: the nth of the `of` ways tried there. */
export interface Placed { name: string; cells: Cell[]; nth: number; of: number }
export type SearchAnswer =
  | { type: "plans"; plans: string[][] }
  | { type: "look"; placed: Placed[]; nodes: number }
  | { type: "end"; at: string | null; share: number; nodes: number; solutions: string[]; tally: Tally }
  | { type: "split"; split: PartSplit | null };

/** Milliseconds between two looks. */
const LOOK_EVERY = 150;

const worker = self as unknown as { onmessage: ((e: MessageEvent<SearchRequest>) => void) | null; postMessage(m: SearchAnswer): void };

/** What is needed to search a figure: its search and what each row stands for. */
function open(code: string) {
  const columns = decodeFigure(code)!, search = searchOf(LEVEL, columns), { rows, meta } = search;
  const names = meta.map(({ pi }) => LEVEL.pieces[pi]?.name ?? "J");
  // the column of a cell is its place here; the pieces' own columns come after
  const cellsOf = rows.map((row) => row.filter((c) => c < columns.length));
  return {
    search,
    count: createCounter(columns),
    placed: (row: number) => ({ name: names[row], cells: cellsOf[row].map((c) => columns[c]) }),
    /** The letters of a solution, as the server keeps it (figures.ts solutionOf). */
    text: (path: number[]) => {
      const letters: string[] = [];
      for (const row of path) for (const c of cellsOf[row]) letters[c] = names[row];
      return letters.join("");
    },
  };
}

let job: ReturnType<typeof open> | null = null;
worker.onmessage = ({ data }) => {
  if (data.type === "open") {
    job = open(data.code);
    worker.postMessage({ type: "plans", plans: job.search.plans().map((parts) => parts.map(pathText)) });
    return;
  }
  if (data.type === "split") {
    const cut = job!.search.split(pathOf(data.prefix), pathOf(data.at));
    const parts = cut?.parts.map((p) => ({ prefix: pathText(p.prefix), at: p.at && pathText(p.at), share: Math.min(1, p.share) }));
    worker.postMessage({ type: "split", split: cut && { weight: cut.weight, parts: parts! } });
    return;
  }
  const { search, count, placed, text } = job!, solutions: string[] = [], tally = noTally();
  const start = performance.now();
  let looked = 0, steps = 0;
  const end = search.run({
    prefix: pathOf(data.prefix), at: data.at === null ? null : pathOf(data.at),
    onSolution: (path) => solutions.push(text(path)),
    pause: (tries, nodes) => {
      const now = performance.now();
      if (data.watch && now - looked > LOOK_EVERY) {
        worker.postMessage({ type: "look", placed: tries.map(({ row, nth, of }) => ({ ...placed(row), nth, of })), nodes: nodes - steps });
        looked = now;
        steps = nodes;
      }
      return now - start > data.ms;
    },
  });
  for (const s of solutions) count(s, tally);
  worker.postMessage({ type: "end", at: end.at && pathText(end.at), share: end.share, nodes: end.nodes, solutions, tally });
};
