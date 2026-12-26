// The worker of «Trova le soluzioni» (solutions-search.ts): it runs one part of the search at a time, for a while.
import type { Cell } from "./game.js";
import { LEVEL } from "./level-data.js";
import { decodeFigure } from "./figures.js";
import { pathOf, pathText } from "./cover-search.js";
import { searchOf } from "./figure-search.js";
import { isJollys, jollyNamer } from "./jolly-shapes.js";
import { createCounter, noTally, type Tally } from "./solution-tally.js";
import type { PartSplit } from "./shared-figures.js";

/** open: the figure to work on (answer: plan). run: goes on with a part for `ms`, or until about `most` solutions are found, or one with a shape the jolly has if `one` (answers: looks, if `looks`, then end). split: cuts what is left of a part (answer: split). */
export type SearchRequest = { type: "open"; code: string } | { type: "run"; prefix: string; at: string | null; ms: number; most: number; one: boolean; looks: Looks | null } | { type: "split"; prefix: string; at: string };
/** When to show the pieces tried: the first time after `wait` milliseconds, then every `every`. */
export interface Looks { wait: number; every: number }
/** A piece the search has placed: the nth of the `of` ways tried there. */
export interface Placed { name: string; cells: Cell[]; nth: number; of: number }
/** fixed: how many of the first pieces are the ones of the part, the same until it is finished. nodes: steps of this run. */
export interface Look { placed: Placed[]; fixed: number; nodes: number }
/** A solution (figures.ts solutionOf) and the shape its jolly has (jolly-shapes.ts). */
export interface Found { text: string; jolly: string }
/** tally: only of the solutions where the jolly has a shape of its own. */
export type SearchAnswer =
  | { type: "plan"; plan: string[] }
  | { type: "look"; look: Look }
  | { type: "end"; at: string | null; share: number; nodes: number; solutions: Found[]; tally: Tally }
  | { type: "split"; split: PartSplit | null };

const worker = self as unknown as { onmessage: ((e: MessageEvent<SearchRequest>) => void) | null; postMessage(m: SearchAnswer): void };

/** What is needed to search a figure: its search and what each row stands for. */
function open(code: string) {
  const columns = decodeFigure(code)!, { search, rows, meta } = searchOf(columns);
  const names = meta.map(({ pi }) => LEVEL.pieces[pi].name);
  // the column of a cell is its place here; the pieces' own columns come after
  const cellsOf = rows.map((row) => row.filter((c) => c < columns.length));
  return {
    search,
    count: createCounter(columns),
    jolly: jollyNamer(columns),
    placed: (row: number) => ({ name: names[row], cells: cellsOf[row].map((c) => columns[c]) }),
    /** The letters of a solution, as the server keeps it (figures.ts solutionOf). */
    text: (path: number[]) => {
      const letters: string[] = Array(columns.length).fill("J"); // what is left is the jolly
      for (const row of path) for (const c of cellsOf[row]) letters[c] = names[row];
      return letters.join("");
    },
  };
}

let job: ReturnType<typeof open> | null = null;
worker.onmessage = ({ data }) => {
  if (data.type === "open") {
    job = open(data.code);
    worker.postMessage({ type: "plan", plan: job.search.plan().map(pathText) });
    return;
  }
  if (data.type === "split") {
    const cut = job!.search.split(pathOf(data.prefix), pathOf(data.at));
    const parts = cut?.parts.map((p) => ({ prefix: pathText(p.prefix), at: p.at && pathText(p.at), share: Math.min(1, p.share) }));
    worker.postMessage({ type: "split", split: cut && { weight: cut.weight, parts: parts! } });
    return;
  }
  const { search, count, jolly, placed, text } = job!, solutions: Found[] = [], tally = noTally();
  const start = performance.now();
  const prefix = pathOf(data.prefix), { looks } = data;
  let next = looks ? start + looks.wait : Infinity;
  const end = search.run({
    prefix, at: data.at === null ? null : pathOf(data.at),
    onSolution: (path) => { const found = text(path); const shape = jolly(found); solutions.push({ text: found, jolly: shape }); return data.one && isJollys(shape); },
    pause: (nodes, tries) => {
      const now = performance.now();
      if (looks && now >= next) {
        worker.postMessage({ type: "look", look: { placed: tries().map(({ row, nth, of }) => ({ ...placed(row), nth, of })), fixed: prefix.length, nodes } });
        next = now + looks.every;
      }
      return now - start > data.ms || solutions.length >= data.most;
    },
  });
  for (const s of solutions) if (isJollys(s.jolly)) count(s.text, tally);
  worker.postMessage({ type: "end", at: end.at && pathText(end.at), share: end.share, nodes: end.nodes, solutions, tally });
};
