// The search of all the solutions, cut in parts: any of them can be stopped, written as a short text, and gone on
// with later or by another computer (solutions-search.ts shares them out, search-worker.ts runs them). An exact cover
// ("dancing links") as countCovers in game.ts, but
// - the jolly comes last: only the other 12 pieces are tried, and what they leave must be 5 cells joined together. So a
//   cell can also be left free, for the jolly: that is one more choice, after the pieces that could cover it;
// - a hole that no pieces can fill is seen at once (fits).
// The order of the search depends only on the rows: if it changes, raise SEARCH_VERSION.
import type { CoverRows } from "./game.js";

/** To be raised when the rows (figure-search.ts) or the order of this search change: the positions kept on the server would mean something else, and the searches begin again. */
export const SEARCH_VERSION = 2;
/** The name of this way to search, kept with the figure (goalsNT.opts, `search`): before it was "jolly-forms", every shape of the jolly tried as a piece. */
export const STRATEGY = "jolly-last";

/** Where a search is: the rows chosen so far, one per piece placed. The cells left free on the way follow from them. */
export type Path = number[];
export const pathText = (p: Path): string => p.join(".");
export const pathOf = (text: string): Path => (text ? text.split(".").map(Number) : []);

/** One choice of the search: the row being tried, and that it is the nth of `of` possible ones there. */
export interface Try { row: number; nth: number; of: number }

export interface Run {
  /** The part: only what begins with these rows. */
  prefix: Path;
  /** Where to go on from (what a run before gave), or null from the start of the part. */
  at: Path | null;
  /** true stops the run right after this one. */
  onSolution: (rows: Path) => unknown;
  /** Asked every now and then, with the steps of this run: true stops the run. tries: the choices made so far. */
  pause: (nodes: number, tries: () => Try[]) => boolean;
}
/** at: where it stopped, null when the part is finished. share: how much of the part is done, 0 to 1 (a guess). nodes: steps made. deepest: the most pieces it placed together. */
export interface RunEnd { at: Path | null; share: number; nodes: number; deepest: Path }

/** A part cut in smaller ones, each `weight` times as big; what is missing to make the whole was already done. */
export interface Split { weight: number; parts: { prefix: Path; at: Path | null; share: number }[] }

/** What to cover. rows: the places of the pieces, the numbers of the cells covered and that of the piece. */
export interface CoverProblem {
  rows: CoverRows;
  /** The cells are the columns 0 to cells - 1, the pieces those after. */
  cells: number;
  pieces: number;
  /** The cells that touch each cell. */
  near: number[][];
}

/** Steps between two calls of pause. */
const PAUSE_EVERY = 1024;
/** Cells of the jolly, and of every piece but one, that has one less. */
const SIZE = 5;

export class CoverSearch {
  private readonly L: Int32Array;
  private readonly R: Int32Array;
  private readonly U: Int32Array;
  private readonly D: Int32Array;
  private readonly C: Int32Array;
  private readonly S: Int32Array;
  private readonly rowOf: Int32Array;
  /** The first node of each row. */
  private readonly nodeOf: number[] = [];
  /** The column of the piece of 4. */
  private readonly small: number;
  /** The cells left for the jolly. */
  private readonly free: number[] = [];
  /** Whether two cells (a * cells + b) can be in the same jolly: no more than 4 steps apart. */
  private readonly close: Uint8Array;
  private readonly seen: Uint8Array;
  private readonly queue: Int32Array;
  /** For the choices of a run while it runs. */
  private scout: CoverSearch | null = null;

  constructor(private readonly problem: CoverProblem) {
    const { rows, cells, pieces, near } = problem, ncol = cells + pieces;
    const n = 1 + ncol + rows.reduce((s, r) => s + r.length, 0);
    const [L, R, U, D, C, rowOf] = Array.from({ length: 6 }, () => new Int32Array(n)), S = new Int32Array(ncol + 1);
    for (let i = 0; i <= ncol; i++) { L[i] = i - 1; R[i] = i + 1; U[i] = D[i] = C[i] = i; }
    L[0] = ncol; R[ncol] = 0;
    let k = ncol + 1;
    rows.forEach((row, ri) => {
      const first = k;
      for (const col of row) {
        const c = col + 1;
        rowOf[k] = ri;
        C[k] = c; U[k] = U[c]; D[k] = c; D[U[c]] = k; U[c] = k; S[c]++;
        L[k] = k - 1; R[k] = k + 1;
        k++;
      }
      L[first] = k - 1; R[k - 1] = first;
      this.nodeOf.push(first);
    });
    this.L = L; this.R = R; this.U = U; this.D = D; this.C = C; this.S = S; this.rowOf = rowOf;
    this.small = 1 + (rows.find((r) => r.length === SIZE)?.find((c) => c >= cells) ?? -1);
    this.seen = new Uint8Array(cells);
    this.queue = new Int32Array(cells);
    this.close = new Uint8Array(cells * cells);
    for (let from = 0; from < cells; from++) {
      let edge = [from];
      this.close[from * cells + from] = 1;
      for (let step = 1; step < SIZE; step++) {
        edge = edge.flatMap((c) => near[c]).filter((c) => !this.close[from * cells + c] && (this.close[from * cells + c] = 1));
      }
    }
  }

  private cover(c: number) {
    const { L, R, U, D, C, S } = this;
    L[R[c]] = L[c]; R[L[c]] = R[c];
    for (let i = D[c]; i !== c; i = D[i])
      for (let j = R[i]; j !== i; j = R[j]) { U[D[j]] = U[j]; D[U[j]] = D[j]; S[C[j]]--; }
  }
  private uncover(c: number) {
    const { L, R, U, D, C, S } = this;
    for (let i = U[c]; i !== c; i = U[i])
      for (let j = L[i]; j !== i; j = L[j]) { S[C[j]]++; U[D[j]] = j; D[U[j]] = j; }
    L[R[c]] = c; R[L[c]] = c;
  }
  private isCell(c: number) { return c <= this.problem.cells; }
  /** Places a row, but for the column `c` it is in there, already covered. */
  private place(r: number) { for (let j = this.R[r]; j !== r; j = this.R[j]) this.cover(this.C[j]); }
  private take(r: number) { for (let j = this.L[r]; j !== r; j = this.L[j]) this.uncover(this.C[j]); }

  /** The column with the fewest choices: the next one to fill. A cell has one more, while the jolly has room. */
  private hardest(): number {
    const { R, S } = this, { cells } = this.problem, more = this.free.length < SIZE ? 1 : 0;
    let best = 0, least = Infinity;
    for (let j = R[0]; j !== 0; j = R[j]) {
      const choices = j <= cells ? S[j] + more : S[j];
      if (choices < least) { least = choices; best = j; }
    }
    return least ? best : 0;
  }
  /** Leaves to the jolly the cell of a column already covered; false if it cannot be. */
  private leave(c: number): boolean {
    const { free, close } = this, { cells } = this.problem;
    if (!this.isCell(c) || free.length === SIZE || !free.every((f) => close[f * cells + c - 1])) return false;
    free.push(c - 1);
    return true;
  }
  /** Whether every hole can be filled: 5 cells for each piece, one time 4; those left to the jolly all in the same. */
  private fits(): boolean {
    const { L, R, seen, queue, free, small } = this, { cells, near } = this.problem;
    seen.fill(1);
    for (let j = R[0]; j !== 0 && j <= cells; j = R[j]) seen[j - 1] = 0;
    for (const c of free) seen[c] = 0;
    let four = small > 0 && R[L[small]] === small; // not placed yet
    for (let from = 0; from < cells; from++) {
      if (seen[from]) continue;
      let size = 1;
      queue[0] = from;
      seen[from] = 1;
      for (let i = 0; i < size; i++) for (const c of near[queue[i]]) if (!seen[c]) { seen[c] = 1; queue[size++] = c; }
      if (size % SIZE === SIZE - 1 && four) four = false;
      else if (size % SIZE) return false;
      if (free.length) {
        let its = 0;
        for (let i = 0; i < size; i++) if (free.includes(queue[i])) its++;
        if (its && (its < free.length || size < SIZE)) return false;
      }
    }
    return true;
  }
  private get placed() { return this.L[0] <= this.problem.cells; } // all the pieces: no column of theirs is left

  /**
   * The choices at this point: `each` for every row that can come next, already placed, until it says true. They are the
   * ones of the hardest column; then, that cell left to the jolly, the ones of the next hardest, and so on.
   */
  private choices(each: (row: number) => boolean | void, only = -1): void {
    const { D, rowOf, free } = this, before = free.length, covered: number[] = [];
    let found = false;
    for (;;) {
      const c = this.hardest();
      if (!c) break;
      this.cover(c);
      covered.push(c);
      for (let r = D[c]; r !== c && !found; r = D[r]) {
        if (only >= 0 && rowOf[r] !== only) continue;
        this.place(r);
        found = !!each(rowOf[r]) || only >= 0;
        this.take(r);
      }
      if (found || !this.leave(c) || !this.fits()) break;
    }
    free.length = before;
    for (let c = covered.pop(); c !== undefined; c = covered.pop()) this.uncover(c);
  }
  /** The rows of the choices at this point. */
  private options(): number[] {
    const { D, rowOf, free } = this, before = free.length, covered: number[] = [], out: number[] = [];
    for (;;) {
      const c = this.hardest();
      if (!c) break;
      for (let r = D[c]; r !== c; r = D[r]) out.push(rowOf[r]);
      this.cover(c);
      covered.push(c);
      if (!this.leave(c) || !this.fits()) break;
    }
    free.length = before;
    for (let c = covered.pop(); c !== undefined; c = covered.pop()) this.uncover(c);
    return out;
  }
  /** The options at each step of a path. */
  private along(path: Path): number[][] {
    const out: number[][] = [];
    const rec = () => {
      if (out.length === path.length) return;
      out.push(this.options());
      this.choices(rec, path[out.length - 1]);
    };
    rec();
    return out;
  }
  private tries(path: Path): Try[] {
    return this.along(path).map((rows, d) => ({ row: path[d], nth: rows.indexOf(path[d]) + 1, of: rows.length }));
  }

  /** Goes on with a part until it is finished or pause says so. */
  run({ prefix, at, onSolution, pause }: Run): RunEnd {
    const path: Path = [];
    let deepest: Path = [];
    let nodes = 0, resuming = !!at?.length, halt = false, stopped: Path | null = null;
    const tries = () => (this.scout ??= new CoverSearch(this.problem)).tries(path);
    const rec = () => {
      const depth = path.length;
      if (resuming && depth === at!.length) resuming = false;
      if (!resuming) {
        if (halt || (nodes && nodes % PAUSE_EVERY === 0 && pause(nodes, tries))) { stopped = path.slice(); return; }
        nodes++;
        if (!this.fits()) return;
        if (depth > deepest.length) deepest = path.slice();
        if (this.placed) { halt = onSolution(path.slice()) === true; return; } // what is left fits: 5 cells joined together
      }
      // the way to where the part begins, or to where it was stopped
      const next = depth < prefix.length ? prefix[depth] : resuming ? at![depth] : -1;
      let skipping = depth >= prefix.length && resuming;
      this.choices((row) => {
        if (skipping && row !== next) return false;
        skipping = false;
        path.push(row);
        rec();
        path.pop();
        return !!stopped;
      }, depth < prefix.length ? next : -1);
    };
    rec();
    if (!stopped) return { at: null, share: 1, nodes, deepest };
    let share = 0, width = 1;
    for (const { nth, of } of this.tries(stopped).slice(prefix.length)) { width /= of; share += (nth - 1) * width; }
    return { at: stopped, share, nodes, deepest };
  }

  /**
   * Cuts what is left of a part stopped at `at`: the branch it is in, and the ones after it. Null when they are fewer than
   * two or more than `max`. The cut is the nearest to the beginning of the part, so the new parts are the biggest there are.
   */
  split(prefix: Path, at: Path, max = 500): Split | null {
    let width = 1, out: Split | null = null, tail = 0;
    for (const [depth, rows] of this.along(at).entries()) {
      if (depth < prefix.length) continue;
      const nth = rows.indexOf(at[depth]);
      width /= rows.length;
      if (out) tail += nth * width; // how far the first of the new parts is
      else if (nth < rows.length - 1) {
        const begin = at.slice(0, depth), rest = rows.slice(nth + 1);
        if (rest.length + 1 > max) break;
        out = { weight: width, parts: [{ prefix: at.slice(0, depth + 1), at, share: 0 }, ...rest.map((row) => ({ prefix: [...begin, row], at: null, share: 0 }))] };
      }
    }
    if (out) out.parts[0].share = tail / out.weight;
    return out;
  }

  /** The beginnings of the search at some depth, and the solutions met before it; no more than one past `max`. */
  private beginnings(depth: number, max: number): Path[] {
    const out: Path[] = [], path: Path = [];
    const rec = () => {
      if (!this.fits()) return;
      if (this.placed || path.length === depth) { out.push(path.slice()); return; }
      this.choices((row) => { path.push(row); rec(); path.pop(); return out.length > max; });
    };
    rec();
    return out;
  }
  /** The whole search in parts: at least `min` if the figure allows it, never more than `max`. None: there is no solution. */
  plan(min = 200, max = 4000): Path[] {
    let parts: Path[] = [[]];
    for (let depth = 1; parts.length && parts.length < min; depth++) {
      const next = this.beginnings(depth, max);
      if (next.length > max || (next.length === parts.length && next.every((p, i) => p.length === parts[i].length))) break;
      parts = next;
    }
    return parts;
  }
}
