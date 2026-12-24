// The worker of «Trova le soluzioni» (solutions-search.ts): it runs one part of the search at a time, for a while.
import { Game, partialProblem, type Cell } from "./game.js";
import { LEVEL } from "./level-data.js";
import { decodeFigure } from "./figures.js";
import { CoverSearch, pathOf, pathText } from "./cover-search.js";

/** open: the figure to work on (answer: plan). run: goes on with a part for `ms` (answers: look, if `watch`, then end). */
export type SearchRequest = { type: "open"; code: string } | { type: "run"; prefix: string; at: string | null; ms: number; watch: boolean };
/** A piece the search has placed: the nth of the `of` ways tried there. */
export interface Placed { name: string; cells: Cell[]; nth: number; of: number }
export type SearchAnswer =
  | { type: "plan"; plan: string[] }
  | { type: "look"; placed: Placed[]; nodes: number }
  | { type: "end"; at: string | null; share: number; nodes: number; solutions: string[] };

/** Milliseconds between two looks. */
const LOOK_EVERY = 150;

const worker = self as unknown as { onmessage: ((e: MessageEvent<SearchRequest>) => void) | null; postMessage(m: SearchAnswer): void };

/** What is needed to search a figure: the rows of the exact cover (partialProblem) and what each one stands for. */
function open(code: string) {
  const cells = decodeFigure(code)!;
  const game = new Game(LEVEL, { name: "", level: 0, solutions: 0, cells, solution: null });
  const { rows, ncol, meta } = partialProblem(game, []);
  const names = meta.map(({ pi }) => (game.pieces[pi].isJolly ? "J" : game.pieces[pi].name));
  const columns = game.targetCells; // the column of a cell is its place here; the pieces' own columns come after
  const cellsOf = rows.map((row) => row.filter((c) => c < columns.length));
  return {
    search: new CoverSearch(rows, ncol),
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
    worker.postMessage({ type: "plan", plan: job.search.plan().map(pathText) });
    return;
  }
  const { search, placed, text } = job!, solutions: string[] = [];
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
  worker.postMessage({ type: "end", at: end.at && pathText(end.at), share: end.share, nodes: end.nodes, solutions });
};
