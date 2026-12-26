// The search of all the solutions of a figure, divided so that a new form of the jolly needs only its own part: the forms
// of the first version are searched together (`base`), each form added later on its own, with the jolly placed before
// everything else (`later`). So the parts and the positions kept on the server hold when a form is added.
//
// To add a form of the jolly: put it at the END of LEVEL.jollyForms (level-data.ts) and add the new number of forms at the
// end of FORMS. The server keeps what was found and the searches half done, and asks only for the parts of that form.
import { CoverSearch, type Path, type Run, type RunEnd, type Split } from "./cover-search.js";
import { Game, partialProblem, type Level, type PartialRow } from "./game.js";

/** The forms of the jolly searched by each version: the first ones of LEVEL.jollyForms. */
export const FORMS = [16];
/**
 * The version FORMS starts from. To be raised past SEARCH_VERSION, with FORMS cut to its last number, when the rows
 * (partialProblem in game.ts, the pieces, the forms already there) or the order of the search (cover-search.ts) change:
 * the positions kept on the server would mean something else, and the searches begin again.
 */
export const FIRST_VERSION = 1;
export const SEARCH_VERSION = FIRST_VERSION + FORMS.length - 1;

/** What a server that knows the search up to version `from` still needs (undefined: it knows nothing): the parts of the versions after. */
export const missing = <T>(plans: T[][], from?: number): T[] => plans.slice(from === undefined ? 0 : from - FIRST_VERSION + 1).flat();

export class FigureSearch {
  /** What each row stands for (the numbers in a Path). */
  readonly rows: number[][];
  readonly meta: PartialRow[];
  private readonly base: CoverSearch;
  private readonly later: CoverSearch | null = null;
  /** The first row of a form added later. */
  private readonly laterFrom: number;

  constructor(game: Game, private readonly forms = FORMS) {
    const { rows, ncol, meta } = partialProblem(game, []);
    const ofVersion = (from: number, to: number) => rows.filter((_, i) => { const f = meta[i].formIndex; return f === null || (f >= from && f < to); });
    this.rows = rows;
    this.meta = meta;
    // the jolly is the last piece and its forms are in order, so the rows of a later one come after all the others
    this.base = new CoverSearch(ofVersion(0, forms[0]), ncol);
    this.laterFrom = ofVersion(0, forms[0]).length;
    if (forms.length > 1) this.later = new CoverSearch(rows.map((r, i) => (this.isJolly(i) && i < this.laterFrom ? [] : r)), ncol, game.targetCells.length + game.jolly!.index);
  }
  private isJolly(row: number) { return this.meta[row].formIndex !== null; }
  private of(prefix: Path): CoverSearch { return prefix[0] >= this.laterFrom ? this.later! : this.base; }

  /** The parts of the search, of each version: the first has the forms of the beginning, the others those they added. */
  plans(): Path[][] {
    return this.forms.map((to, v) => (v ? this.meta.flatMap((m, i) => (m.formIndex !== null && m.formIndex >= this.forms[v - 1] && m.formIndex < to ? [[i]] : [])) : this.base.plan()));
  }
  run(run: Run): RunEnd { return this.of(run.prefix).run(run); }
  split(prefix: Path, at: Path): Split | null { return this.of(prefix).split(prefix, at); }
}

/** The search of a figure of `level`. */
export const searchOf = (level: Level, cells: Game["targetCells"], forms = FORMS) =>
  new FigureSearch(new Game(level, { name: "", level: 0, solutions: 0, cells, solution: null }), forms);
