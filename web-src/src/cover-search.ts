// The search of all the solutions, cut in parts: any of them can be stopped, written as a short text, and gone on
// with later or by another computer (solutions-search.ts shares them out, search-worker.ts runs them). Same method
// as countCovers in game.ts (exact cover, "dancing links"), but the order of the search depends only on the rows.
import type { CoverRows } from "./game.js";

/** To be raised when the rows (partialProblem in game.ts, LEVEL) or the order of this search change: the positions kept on the server would mean something else. */
export const SEARCH_VERSION = 1;

/** Where a search is: the rows chosen so far, one per piece placed. */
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
  onSolution: (rows: Path) => void;
  /** Asked every now and then, with the choices made so far and the steps of this run: true stops the run. */
  pause: (tries: Try[], nodes: number) => boolean;
}
/** at: where it stopped, null when the part is finished. share: how much of the part is done, 0 to 1 (a guess). nodes: steps made. */
export interface RunEnd { at: Path | null; share: number; nodes: number }

/** Steps between two calls of pause. */
const PAUSE_EVERY = 1024;

export class CoverSearch {
  private readonly L: Int32Array;
  private readonly R: Int32Array;
  private readonly U: Int32Array;
  private readonly D: Int32Array;
  private readonly C: Int32Array;
  private readonly S: Int32Array;
  private readonly rowOf: Int32Array;

  constructor(rows: CoverRows, ncol: number) {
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
    });
    this.L = L; this.R = R; this.U = U; this.D = D; this.C = C; this.S = S; this.rowOf = rowOf;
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
  /** The column with the fewest rows left: the next one to fill. */
  private hardest(): number {
    const { R, S } = this;
    let best = R[0];
    for (let j = R[best]; j !== 0; j = R[j]) if (S[j] < S[best]) best = j;
    return best;
  }

  /** Goes on with a part until it is finished or pause says so. */
  run({ prefix, at, onSolution, pause }: Run): RunEnd {
    const { L, R, D, C, S, rowOf } = this;
    const path: Path = [], nth: number[] = [], of: number[] = [];
    let nodes = 0, resuming = !!at?.length, stop: RunEnd | null = null;
    const share = () => {
      let sum = 0, width = 1;
      for (let d = prefix.length; d < path.length; d++) { width /= of[d]; sum += (nth[d] - 1) * width; }
      return sum;
    };
    const rec = () => {
      const depth = path.length;
      if (resuming && depth === at!.length) resuming = false;
      if (!resuming) {
        if (nodes && nodes % PAUSE_EVERY === 0 && pause(path.map((row, d) => ({ row, nth: nth[d], of: of[d] })), nodes)) {
          stop = { at: path.slice(), share: share(), nodes };
          return;
        }
        nodes++;
        if (R[0] === 0) { onSolution(path.slice()); return; }
      }
      const c = this.hardest();
      if (!S[c]) return;
      of[depth] = S[c];
      nth[depth] = 0;
      this.cover(c);
      for (let r = D[c]; r !== c && !stop; r = D[r]) {
        nth[depth]++;
        const row = rowOf[r];
        if (depth < prefix.length ? row !== prefix[depth] : resuming && row !== at![depth]) continue;
        for (let j = R[r]; j !== r; j = R[j]) this.cover(C[j]);
        path.push(row);
        rec();
        path.pop();
        for (let j = L[r]; j !== r; j = L[j]) this.uncover(C[j]);
      }
      this.uncover(c);
    };
    rec();
    return stop ?? { at: null, share: 1, nodes };
  }

  /** The beginnings of the search at some depth, and the solutions met before it. */
  private beginnings(depth: number, max: number): Path[] {
    const { L, R, D, C, S, rowOf } = this, out: Path[] = [], path: Path = [];
    const rec = () => {
      if (R[0] === 0 || path.length === depth) { out.push(path.slice()); return; }
      const c = this.hardest();
      if (!S[c]) return;
      this.cover(c);
      for (let r = D[c]; r !== c && out.length <= max; r = D[r]) {
        for (let j = R[r]; j !== r; j = R[j]) this.cover(C[j]);
        path.push(rowOf[r]);
        rec();
        path.pop();
        for (let j = L[r]; j !== r; j = L[j]) this.uncover(C[j]);
      }
      this.uncover(c);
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
