// Kuedro game logic: grid, pieces, 24 orientations, placement checks.
// No rendering here, so it can be tested with Node.

/** A cell of the grid or a step between cells: [x, y, z] (whole numbers). */
export type Cell = number[];
/** A 3x3 integer rotation matrix, row-major (9 numbers). */
export type Matrix = number[];
/** A colour as [r, g, b], each 0..1. */
export type RGB = number[];

/** One of the forms the jolly can take. */
export interface JollyForm { name: string; color: RGB; cells: Cell[] }
/** A piece as the level describes it. */
export interface PieceDef {
  name: string;
  pretty?: string;
  id: number;
  color: RGB;
  cells: Cell[];
  isJolly?: boolean;
  forms?: JollyForm[];
}
/** The pieces of the game (Unity scene or database). */
export interface Level { name: string; dims: number[]; pieces: PieceDef[]; jollyForms?: JollyForm[] }
/** A solution: the cells of each piece by name ("J" for the jolly). */
export type Solution = Record<string, Cell[]>;
/** A target figure with its stored solution(s). */
export interface Goal {
  name: string;
  /** a figure made by the player (figures.ts): the name it was given */
  title?: string;
  custom?: boolean;
  /** made by another player: from the server (goal-sources.ts), and from which table */
  shared?: boolean;
  source?: "goalsNT";
  /** of a bundle of levels (distribution/offers.ts): its id */
  bundle?: string;
  level: number;
  /** how many solutions the figure has (from the database) */
  solutions: number;
  cells: Cell[];
  /** the database's id of each cell, same order as cells */
  ids?: number[];
  solution: Solution | null;
  /** its fixed options, when its table has them (level-options.ts) */
  opts?: Record<string, boolean | number | string>;
  stored?: (Solution | null)[];
  /** the game's own figures (not in the database): every solution, written as in layoutOf */
  layouts?: string[];
  [extra: string]: unknown;
}
/** Where a piece is: in the tray, placed right, partly out of the figure, or on another piece. */
export type PieceState = "tray" | "ok" | "outside" | "overlap";
/** A position and a rotation (index into ROTATIONS). */
export interface Placement { pos: Cell; rot: number }
/** A piece put somewhere (a step of a solution or a hint); formIndex is the jolly's form, else null. */
export interface Step extends Placement { piece: Piece; formIndex: number | null }
/** Exact-cover rows: each the list of column ids it covers. */
export type CoverRows = number[][];
/** What countCovers finds. */
export interface CoverCount { count: number; complete: boolean; first?: number[] | null }

/** All 24 proper rotations of the cube, as integer 3x3 matrices (row-major). */
export const ROTATIONS = (() => {
  const mul = (a: Matrix, b: Matrix): Matrix => {
    const r: number[] = new Array(9).fill(0);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
    return r;
  };
  const rx = [1, 0, 0, 0, 0, -1, 0, 1, 0];
  const ry = [0, 0, 1, 0, 1, 0, -1, 0, 0];
  const rz = [0, -1, 0, 1, 0, 0, 0, 0, 1];
  const id = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const seen = new Map([[id.join(), id]]);
  const queue = [id];
  while (queue.length) {
    const m = queue.shift()!;
    for (const g of [rx, ry, rz]) {
      const n = mul(g, m);
      const k = n.join();
      if (!seen.has(k)) { seen.set(k, n); queue.push(n); }
    }
  }
  return [...seen.values()];
})();

const ROT_INDEX = new Map(ROTATIONS.map((m, i) => [m.join(), i]));

export function applyRot(m: Matrix, c: Cell): Cell {
  return [
    m[0] * c[0] + m[1] * c[1] + m[2] * c[2],
    m[3] * c[0] + m[4] * c[1] + m[5] * c[2],
    m[6] * c[0] + m[7] * c[1] + m[8] * c[2],
  ];
}

/** Rotation index after turning by +90 degrees around a unit axis ([1,0,0], [0,-1,0], ...). */
export function rotateIndex(rotIndex: number, axis: Cell): number {
  const [x, y, z] = axis;
  const s = x + y + z; // +1 or -1
  let g;
  if (x) g = [1, 0, 0, 0, 0, -s, 0, s, 0];
  else if (y) g = [0, 0, s, 0, 1, 0, -s, 0, 0];
  else g = [0, -s, 0, s, 0, 0, 0, 0, 1];
  const m = ROTATIONS[rotIndex];
  const r: number[] = new Array(9).fill(0);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) r[i * 3 + j] += g[i * 3 + k] * m[k * 3 + j];
  return ROT_INDEX.get(r.join())!;
}

export const key = (c: Cell): string => c[0] + "," + c[1] + "," + c[2];

/** Shape key that is the same for every rotation and position of a set of cells. */
export function shapeKey(cells: Cell[]): string {
  let best: string | null = null;
  for (const m of ROTATIONS) {
    const rc = cells.map((c) => applyRot(m, c));
    const mn = [0, 1, 2].map((i) => Math.min(...rc.map((c) => c[i])));
    const k = rc.map((c) => c.map((v, i) => v - mn[i]).join()).sort().join("|");
    if (best === null || k < best) best = k;
  }
  return best!;
}

/** All the cells of a box, for levels without a target figure. */
export function boxCells(dims: number[]): Cell[] {
  const cells: Cell[] = [];
  for (let y = 0; y < dims[1]; y++)
    for (let z = 0; z < dims[2]; z++)
      for (let x = 0; x < dims[0]; x++) cells.push([x, y, z]);
  return cells;
}

export class Piece {
  index: number;
  name: string;
  pretty: string;
  id: number;
  color: RGB;
  isJolly: boolean;
  /** jolly only: the forms it can take */
  forms: JollyForm[] | null;
  formIndex: number;
  /** jolly only: the forms it may take (null: all) */
  allowed: Set<number> | null;
  cells!: Cell[];
  pivot!: Cell;
  onBoard: boolean;
  pos: Cell;
  rot: number;
  state: PieceState;

  constructor(def: PieceDef, index: number) {
    this.index = index;
    this.name = def.name;
    this.pretty = def.pretty || def.name;
    this.id = def.id;
    this.color = def.color;
    this.isJolly = !!def.isJolly;
    this.forms = def.forms || null; // jolly only
    this.formIndex = 0;
    this.allowed = null; // jolly only: the forms it may take (null: all)
    this.setCells(def.cells);
    this.onBoard = false;
    this.pos = [0, 0, 0];
    this.rot = 0;
    this.state = "tray"; // tray | ok | outside | overlap
  }

  setCells(cells: Cell[]) {
    this.cells = cells.map((c) => c.slice());
    // Pivot: the cell closest to the centroid (keeps rotations in place, like Unity's centerCube).
    const n = this.cells.length;
    const ctr = [0, 1, 2].map((i) => this.cells.reduce((s, c) => s + c[i], 0) / n);
    let best = this.cells[0], bd = Infinity;
    for (const c of this.cells) {
      const d = (c[0] - ctr[0]) ** 2 + (c[1] - ctr[1]) ** 2 + (c[2] - ctr[2]) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    this.pivot = best.slice();
  }

  /** The forms the jolly may take (indices), all unless some are switched off. */
  formIndices(): number[] {
    if (!this.forms) return [];
    return this.forms.map((_, i) => i).filter((i) => !this.allowed || this.allowed.has(i));
  }

  /** Grid cells occupied with the current (or given) position and rotation. */
  worldCells(pos: Cell = this.pos, rot: number = this.rot): Cell[] {
    const m = ROTATIONS[rot];
    return this.cells.map((c) => {
      const r = applyRot(m, [c[0] - this.pivot[0], c[1] - this.pivot[1], c[2] - this.pivot[2]]);
      return [r[0] + pos[0], r[1] + pos[1], r[2] + pos[2]];
    });
  }
}

/** True when the cells all lie in one plane of the grid, lying or standing. */
export const isFlat = (cells: Cell[]) => [0, 1, 2].some((i) => cells.every((c) => c[i] === cells[0][i]));

/** How far from the box (in cells) a piece taken from the tray may be laid. */
export const PARK_MAX = 3;

export class Game {
  goal: Goal | null;
  /** the cells of the figure, moved so the lowest corner is at 0,0,0 */
  targetCells: Cell[];
  dims: number[];
  target: Set<string>;
  pieces: Piece[];
  jolly: Piece | null;
  /** the jolly's forms offered to the player (indices): on a flat figure only the flat ones, the others never fit */
  jollyChoice: number[];
  cellCount: number;
  listeners: Set<(game: Game) => void>;

  /**
   * @param level pieces and jolly forms
   * @param goal optional target figure {name, cells, solution}; without it the target is the level's box
   */
  constructor(level: Level, goal: Goal | null = null) {
    this.goal = goal;
    const cells = goal ? goal.cells : boxCells(level.dims);
    const mn = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i])));
    this.targetCells = cells.map((c) => c.map((v, i) => v - mn[i]));
    this.dims = [0, 1, 2].map((i) => Math.max(...this.targetCells.map((c) => c[i])) + 1);
    this.target = new Set(this.targetCells.map(key));
    this.pieces = level.pieces.map((p, i) => new Piece(p, i));
    this.jolly = null;
    if (level.jollyForms && level.jollyForms.length) {
      const f0 = level.jollyForms[0];
      this.jolly = new Piece(
        { name: "Jolly", pretty: "Jolly", id: 13, color: [1, 0.78, 0.25], cells: f0.cells, isJolly: true, forms: level.jollyForms },
        this.pieces.length,
      );
      this.pieces.push(this.jolly);
    }
    this.jollyChoice = this.formsForFigure();
    if (this.jollyChoice.length) this.shapeJolly(this.jollyChoice[0]);
    this.cellCount = this.target.size;
    this.listeners = new Set();
  }

  onChange(fn: (game: Game) => void) { this.listeners.add(fn); }
  emit() { this.evaluate(); for (const fn of this.listeners) fn(this); }

  /** True when the cell is part of the target figure. */
  inside(c: Cell): boolean {
    return this.target.has(key(c));
  }

  /** Map of occupied grid cells -> list of pieces, ignoring `except`. */
  occupancy(except: Piece | null = null): Map<string, Piece[]> {
    const occ = new Map<string, Piece[]>();
    for (const p of this.pieces) {
      if (!p.onBoard || p === except) continue;
      for (const c of p.worldCells()) {
        const k = key(c);
        if (!occ.has(k)) occ.set(k, []);
        occ.get(k)!.push(p);
      }
    }
    return occ;
  }

  /** The cells held by more than one piece, in the figure or out of it, with the pieces there. */
  sharedCells(): { cell: Cell; pieces: Piece[] }[] {
    return [...this.occupancy()].filter(([, ps]) => ps.length > 1).map(([k, pieces]) => ({ cell: k.split(",").map(Number), pieces }));
  }

  /**
   * The free position nearest to where the piece is, turned as it is: all in the figure or all out of the
   * box (not under the table), on no other piece. At the same distance in the figure is better. Null: none.
   */
  freePosition(piece: Piece): Cell | null {
    const occ = this.occupancy(piece);
    let best: { pos: Cell; d: number } | null = null;
    // the cells of the box and those around it, for the pivot; a piece reaches at most 4 cells from it
    const reach = PARK_MAX + 4, range = (n: number) => Array.from({ length: n + 2 * reach }, (_, i) => i - reach);
    for (const x of range(this.dims[0])) for (const y of range(this.dims[1])) for (const z of range(this.dims[2])) {
      const pos = [x, y, z], steps = pos.reduce((s, v, i) => s + Math.abs(v - piece.pos[i]), 0);
      if (best && steps >= best.d) continue;
      const inside = this.fits(piece, pos, piece.rot, occ);
      const d = steps + (inside ? 0 : 0.5);
      if (best && d >= best.d) continue;
      if (inside || piece.worldCells(pos).every((c) => c[1] >= 0 && this.boxDistance(c) >= 1 && !occ.has(key(c)))) best = { pos, d };
    }
    return best?.pos ?? null;
  }

  fits(piece: Piece, pos: Cell, rot: number, occ: Map<string, unknown>): boolean {
    for (const c of piece.worldCells(pos, rot)) {
      if (!this.inside(c) || occ.has(key(c))) return false;
    }
    return true;
  }

  /**
   * Updates every piece's state (ok / outside / overlap). A piece with a cell out of the figure is
   * "outside" and does not count for the others: it makes no piece placed right "overlap", so the
   * solutions still possible are searched as if it were not there.
   */
  evaluate() {
    const occ = new Map<string, number>();
    for (const p of this.pieces) {
      if (!p.onBoard) { p.state = "tray"; continue; }
      const cells = p.worldCells();
      if (cells.some((c) => !this.inside(c))) { p.state = "outside"; continue; }
      p.state = "ok";
      for (const c of cells) occ.set(key(c), (occ.get(key(c)) || 0) + 1);
    }
    for (const p of this.pieces)
      if (p.state === "ok" && p.worldCells().some((c) => occ.get(key(c))! > 1)) p.state = "overlap";
  }

  get placedCount() { return this.pieces.filter((p) => p.onBoard && p.state === "ok").length; }

  get filledCells() {
    let n = 0;
    for (const p of this.pieces) if (p.onBoard && p.state === "ok") n += p.cells.length;
    return n;
  }

  get solved() {
    return this.filledCells === this.cellCount && this.pieces.every((p) => !p.onBoard || p.state === "ok");
  }

  /**
   * Takes a piece from the tray and lays it on the table around the figure, never in it: the player
   * then moves it in. `score(cells)` (optional, lower is better) lets the page prefer the spots
   * nearest the viewer.
   */
  placeFromTray(piece: Piece, score: ((cells: Cell[]) => number) | null = null) {
    if (piece.onBoard) return;
    const spot = this.parkSpot(piece, this.occupancy(piece), score);
    if (spot) { piece.pos = spot.pos; piece.rot = spot.rot; }
    else {
      // No room: park it above the box, the player moves it.
      piece.rot = 0;
      piece.pos = [Math.floor(this.dims[0] / 2), this.dims[1] + 1, Math.floor(this.dims[2] / 2)];
    }
    piece.onBoard = true;
    this.emit();
  }

  /** Takes a piece from the tray and puts it on the first free spot in the figure (Unity: FINDNEWPLACE). */
  placeInFigure(piece: Piece) {
    if (piece.onBoard) return;
    const spot = this.findSpot(piece, this.occupancy(piece));
    if (!spot) return this.placeFromTray(piece);
    piece.pos = spot.pos; piece.rot = spot.rot;
    piece.onBoard = true;
    this.emit();
  }

  /** Steps from the box (its bounding box) to a cell: 0 inside, 1 right next to it, and so on. */
  boxDistance(c: Cell): number {
    return Math.max(...c.map((v, i) => (v < 0 ? -v : v >= this.dims[i] ? v - this.dims[i] + 1 : 0)));
  }

  /**
   * A free spot around the box for the piece: every cell out of the box by 1 to PARK_MAX steps, lying
   * as flat as it can on the table, apart from the other pieces. Null when there is no room.
   */
  parkSpot(piece: Piece, occ: Map<string, unknown>, score: ((cells: Cell[]) => number) | null = null): (Placement & { s: number }) | null {
    const taken = new Set(occ.keys());
    const near = (c: Cell) => {
      for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]])
        if (taken.has(key([c[0] + d[0], c[1] + d[1], c[2] + d[2]]))) return true;
      return false;
    };
    const [X, Y, Z] = this.dims;
    let best: (Placement & { s: number }) | null = null;
    for (let r = 0; r < ROTATIONS.length; r++) {
      const base = piece.worldCells([0, 0, 0], r);
      const mn = [0, 1, 2].map((i) => Math.min(...base.map((c) => c[i])));
      const mx = [0, 1, 2].map((i) => Math.max(...base.map((c) => c[i])));
      const height = mx[1] - mn[1];
      for (let y = 0; y < Y; y++)
        for (let x = -PARK_MAX - mx[0] + mn[0]; x <= X + PARK_MAX; x++)
          for (let z = -PARK_MAX - mx[2] + mn[2]; z <= Z + PARK_MAX; z++) {
            const pos = [x - mn[0], y - mn[1], z - mn[2]];
            const cells = base.map((c) => [c[0] + pos[0], c[1] + pos[1], c[2] + pos[2]]);
            const dist = cells.map((c) => this.boxDistance(c));
            if (Math.min(...dist) < 1 || Math.max(...dist) > PARK_MAX) continue;
            if (cells.some((c) => taken.has(key(c)))) continue;
            // low and flat first, then off the others, then a groove from the box, then the page's choice
            let s = y * 1000 + height * 200 + (cells.some(near) ? 400 : 0) + (Math.min(...dist) < 2 ? 50 : 0);
            if (score) s += score(cells);
            if (!best || s < best.s) best = { s, pos, rot: r };
          }
    }
    return best;
  }

  findSpot(piece: Piece, occ: Map<string, unknown>): Placement | null {
    // the pivot is one of the piece's cells, so it must land on a target cell
    for (const pos of this.targetCells)
      for (let r = 0; r < ROTATIONS.length; r++) {
        if (this.fits(piece, pos, r, occ)) return { pos: pos.slice(), rot: r };
      }
    return null;
  }

  /** Position and rotation that put the piece exactly on these cells, or null. */
  placementFor(piece: Piece, cells: Cell[]): Placement | null {
    const want = cells.map(key).sort().join("|");
    for (const pos of cells)
      for (let r = 0; r < ROTATIONS.length; r++) {
        if (piece.worldCells(pos, r).map(key).sort().join("|") === want) return { pos: pos.slice(), rot: r };
      }
    return null;
  }

  /** Index of the jolly form with the same shape as these cells, or -1. */
  jollyFormFor(cells: Cell[]): number {
    if (!this.jolly?.forms) return -1;
    const k = shapeKey(cells);
    return this.jolly.forms.findIndex((f) => shapeKey(f.cells) === k);
  }

  toTray(piece: Piece) {
    piece.onBoard = false;
    this.emit();
  }

  clear() {
    for (const p of this.pieces) p.onBoard = false;
    this.emit();
  }

  /** Moves by one cell; refuses to leave the play area by more than a few cells. */
  move(piece: Piece, axis: Cell): boolean {
    const np = [piece.pos[0] + axis[0], piece.pos[1] + axis[1], piece.pos[2] + axis[2]];
    const lim = 10; // room to take a piece well out of the box (it then goes back to the tray)
    const cells = piece.worldCells(np);
    for (const c of cells)
      for (let i = 0; i < 3; i++)
        if (c[i] < -lim || c[i] >= this.dims[i] + lim) return false;
    piece.pos = np;
    this.emit();
    return true;
  }

  /** Turns by `quarters` quarter turns around the axis. */
  rotate(piece: Piece, axis: Cell, quarters = 1): boolean {
    for (let k = 0; k < quarters; k++) piece.rot = rotateIndex(piece.rot, axis);
    this.emit();
    return true;
  }

  /** Jolly: switch to another form, keeping position and rotation. */
  setJollyForm(formIndex: number) {
    if (!this.jolly?.forms) return;
    this.shapeJolly(formIndex);
    this.emit();
  }

  private shapeJolly(formIndex: number) {
    const j = this.jolly!;
    j.formIndex = formIndex;
    j.setCells(j.forms![formIndex].cells);
  }

  /** The value of jollyChoice: all the forms when the figure is not flat, or when no form is. */
  private formsForFigure(): number[] {
    const forms = this.jolly?.forms ?? [], all = forms.map((_, i) => i);
    const flat = isFlat(this.targetCells) ? all.filter((i) => isFlat(forms[i].cells)) : [];
    return flat.length ? flat : all;
  }
}

/** The unit steps along the grid axes, both ways: what a piece can turn around. */
const TURN_AXES: Cell[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/**
 * The turns worth making for this puzzle («Salta le rotazioni inutili»). Returns how many quarter turns
 * around an axis bring the piece to its next useful orientation: 1, more when the first ones are of no
 * use. No axis is of no use, only orientations are: when all of them round it are, the piece turns half way round (2). An orientation is of no use when the piece looks the same as now or fits
 * nowhere in the empty figure. The pieces already there do not count, not even the fixed ones: near the
 * end hardly any orientation fits what is left, and turns would look forbidden for no reason.
 * A piece is never left stuck: if skipping would put some useful orientation out of reach, every turn counts.
 */
export function usefulTurns(game: Game, piece: Piece): (axis: Cell) => number {
  const empty = new Map<string, unknown>();
  // the look of each orientation: its cells from their lowest corner
  const looks = ROTATIONS.map((_, r) => {
    const cells = piece.worldCells([0, 0, 0], r);
    const mn = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i])));
    return cells.map((c) => key(c.map((v, i) => v - mn[i]))).sort().join("|");
  });
  const fitting = new Set(looks.filter((_, r) => game.targetCells.some((pos) => game.fits(piece, pos, r, empty))));
  const next = (rot: number, axis: Cell): { rot: number; quarters: number } | null => {
    let r = rot;
    for (let quarters = 1; quarters <= 3; quarters++) {
      r = rotateIndex(r, axis);
      if (looks[r] !== looks[rot] && fitting.has(looks[r])) return { rot: r, quarters };
    }
    return null;
  };
  const seen = new Set([piece.rot]), queue = [piece.rot];
  for (let r = queue.pop(); r !== undefined; r = queue.pop())
    for (const axis of TURN_AXES) {
      const n = next(r, axis);
      if (n && !seen.has(n.rot)) { seen.add(n.rot); queue.push(n.rot); }
    }
  const reached = new Set([...seen].map((r) => looks[r]));
  if (!fitting.size || [...fitting].some((l) => !reached.has(l))) return () => 1;
  const from = piece.rot;
  return (axis) => next(from, axis)?.quarters ?? 2;
}

/**
 * Exact-cover solver (Knuth's Algorithm X). Keeps the pieces already placed correctly,
 * tries every jolly form if the jolly is not on the board yet.
 * Returns [{piece, pos, rot, formIndex}] for the missing pieces, or null.
 */
export function solve(game: Game, maxNodes = 300000): Step[] | null {
  const cellIndex = new Map(game.targetCells.map((c, i) => [key(c), i]));
  const N = cellIndex.size;
  const idx = (c: Cell) => cellIndex.get(key(c))!;
  const fixed = game.pieces.filter((p) => p.onBoard && p.state === "ok");
  const taken = new Set<number>();
  for (const p of fixed) for (const c of p.worldCells()) taken.add(idx(c));
  const free = game.pieces.filter((p) => !fixed.includes(p));

  const jolly = game.jolly;
  const formsToTry = jolly && free.includes(jolly) ? jolly.formIndices() : [jolly ? jolly.formIndex : 0];
  const savedForm = jolly ? jolly.formIndex : 0;

  try {
    for (const form of formsToTry) {
      if (jolly?.forms && free.includes(jolly)) jolly.setCells(jolly.forms[form].cells);
      const rows: { pi: number; pos: Cell; rot: number; cols: number[] }[] = [];
      free.forEach((p, pi) => {
        const seen = new Set<string>();
        for (let r = 0; r < ROTATIONS.length; r++) {
          // the pivot is one of the piece's cells, so only target cells can hold it
          for (const pos of game.targetCells) {
            const cells = p.worldCells(pos, r);
            if (!cells.every((c) => game.inside(c))) continue;
            const ids = cells.map(idx);
            if (ids.some((i) => taken.has(i))) continue;
            const k = ids.slice().sort((a, b) => a - b).join();
            if (seen.has(k)) continue;
            seen.add(k);
            rows.push({ pi, pos: pos.slice(), rot: r, cols: [N + pi, ...ids] });
          }
        }
      });
      const ncol = N + free.length;
      const colRows: number[][] = Array.from({ length: ncol }, () => []);
      rows.forEach((row, i) => row.cols.forEach((c) => colRows[c].push(i)));
      const active = new Uint8Array(rows.length).fill(1);
      const covered = new Uint8Array(ncol);
      for (const t of taken) covered[t] = 1;
      const sol: number[] = [];
      let nodes = 0;
      const rec = (): boolean => {
        if (++nodes > maxNodes) return false;
        let best = -1, bc = Infinity;
        for (let c = 0; c < ncol; c++) {
          if (covered[c]) continue;
          let n = 0;
          for (const r of colRows[c]) if (active[r]) n++;
          if (n < bc) { bc = n; best = c; if (n === 0) return false; }
        }
        if (best < 0) return true;
        for (const r of colRows[best]) {
          if (!active[r]) continue;
          const removed: number[] = [];
          for (const c of rows[r].cols) {
            covered[c] = 1;
            for (const r2 of colRows[c]) if (active[r2]) { active[r2] = 0; removed.push(r2); }
          }
          sol.push(r);
          if (rec()) return true;
          sol.pop();
          for (const c of rows[r].cols) covered[c] = 0;
          for (const r2 of removed) active[r2] = 1;
        }
        return false;
      };
      if (rec()) {
        return sol.map((i) => {
          const row = rows[i];
          return { piece: free[row.pi], pos: row.pos, rot: row.rot, formIndex: free[row.pi] === jolly ? form : null };
        });
      }
    }
    return null;
  } finally {
    if (jolly?.forms) jolly.setCells(jolly.forms[savedForm].cells);
  }
}

/**
 * Builds a level from the rows of the Unity "blocks" table, the same columns
 * customize.ImportFromDB reads: [name, index, pretty, v, u, h, map, info].
 * map is h x u x v of 0/1 (Mino.reloadFromFSDATA: coords = (u, h, v)); info may hold {color:[r,g,b]}.
 * Unity's z is flipped for three.js. Pieces with index 13 are jolly forms.
 */
export function levelFromUnityBlocks(rows: unknown[][], dims: number[]): Level {
  const pieces: PieceDef[] = [], jollyForms: JollyForm[] = [];
  for (const row of rows) {
    const [name, index, pretty, v, u, h] = row;
    const map: number[][][] = typeof row[6] === "string" ? JSON.parse(row[6]) : row[6];
    let info = row[7] as { color?: unknown } | string | null;
    if (typeof info === "string") { try { info = JSON.parse(info); } catch { info = null; } }
    const cells: Cell[] = [];
    for (let hh = 0; hh < Number(h); hh++)
      for (let uu = 0; uu < Number(u); uu++)
        for (let vv = 0; vv < Number(v); vv++)
          if (+map[hh][uu][vv] === 1) cells.push([uu, hh, -vv]);
    const color: RGB = info && typeof info === "object" && Array.isArray(info.color)
      ? info.color.slice(0, 3)
      : [0.2 + Math.random() * 0.8, 0.2 + Math.random() * 0.8, 0.2 + Math.random() * 0.8];
    const id = Number(index);
    if (id === 13) jollyForms.push({ name: String(name), color, cells });
    else pieces.push({ name: String(name), pretty: String(pretty), id, color, cells });
  }
  pieces.sort((a, b) => a.id - b.id);
  return { name: "server", dims, pieces, jollyForms };
}

/**
 * Next hint from the stored solution of the target figure (the database), when the pieces already
 * placed right all agree with it. Returns [{piece, pos, rot, formIndex}] for the missing pieces, or null
 * when the board has gone a different way (then use solve()). asked: a piece taken as missing even if it is placed.
 */
export function hintFromSolution(game: Game, asked: Piece | null = null): Step[] | null {
  const sol = game.goal && game.goal.solution;
  if (!sol) return null;
  const cellsOf = (p: Piece) => sol[p.isJolly ? "J" : p.name];
  const same = (a: Cell[], b: Cell[]) => a.map(key).sort().join("|") === b.map(key).sort().join("|");
  const steps: { piece: Piece; cells: Cell[]; formIndex: number | null }[] = [];
  for (const p of game.pieces) {
    const cells = cellsOf(p);
    if (!cells) return null;
    if (p !== asked && p.onBoard && p.state === "ok") {
      if (!same(p.worldCells(), cells)) return null;
      continue;
    }
    let formIndex: number | null = null;
    if (p.isJolly) {
      formIndex = game.jollyFormFor(cells);
      if (formIndex < 0) return null;
    }
    steps.push({ piece: p, cells, formIndex });
  }
  // turn each missing piece into a position and rotation (the jolly takes the form the solution uses)
  return steps.map((s) => {
    const p = s.piece;
    const saved = p.formIndex;
    if (p.forms && s.formIndex !== null) p.setCells(p.forms[s.formIndex].cells);
    const at = game.placementFor(p, s.cells);
    if (p.forms && p.isJolly) p.setCells(p.forms[saved].cells);
    return at && { piece: p, pos: at.pos, rot: at.rot, formIndex: s.formIndex };
  }).filter((s): s is Step => !!s);
}

/**
 * The places of a piece (keys of Candidate, k) in the solutions that came with the figure (Goal.stored) and hold
 * every other piece placed right where it lies now; the jolly in a shape it may take.
 */
export function storedPlaces(game: Game, piece: Piece): string[] {
  const keyOf = (cells: Cell[]) => cells.map(key).sort().join("|"), column = (p: Piece) => (p.isJolly ? "J" : p.name);
  const placed = game.pieces.filter((p) => p !== piece && p.onBoard && p.state === "ok").map((p) => [column(p), keyOf(p.worldCells())]);
  return (game.goal?.stored ?? []).flatMap((sol) => {
    const cells = sol?.[column(piece)];
    return sol && cells && jollyFits(game, sol.J, piece) && placed.every(([c, k]) => sol[c] && keyOf(sol[c]) === k) ? [keyOf(cells)] : [];
  });
}
/** Whether the jolly, if it is still to place, may take the shape it has in a solution (a challenge may hold it to one). */
export function jollyFits(game: Game, cells: Cell[] | undefined, asked: Piece | null = null): boolean {
  const j = game.jolly;
  if (!j || !cells || (j !== asked && j.onBoard && j.state === "ok")) return true;
  return j.formIndices().includes(game.jollyFormFor(cells));
}

/**
 * The piece the mixed hint is for: the one in hand, wherever it is; else one laid out of its place (off the
 * tray, not well placed); with none of those, the next of the tray. The stored solution's order wins when it holds.
 * null: every piece is well placed.
 */
export function mixedHintPiece(game: Game, inHand: Piece | null): Piece | null {
  const loose = (p: Piece) => p.onBoard && p.state !== "ok";
  if (inHand) return inHand;
  const next = hintFromSolution(game)?.map((s) => s.piece) || [];
  const left = [...next, ...game.pieces.filter((p) => !p.onBoard || loose(p))];
  return left.find(loose) || left[0] || null;
}

/**
 * Target figures from the Unity database rows, in the format of
 * "SELECT * FROM goals INNER JOIN counts ON goals.name = counts.goal" (cached in Data/GoalsA.json)
 * and of the stored solutions (Data/GoalsB.json: hash_X ... hash_J, goal).
 *
 * hashSeeds is planes x rows x cols; a number > 0 is the id of a cell of the figure.
 * Unity puts plane p at height p, row r at depth r (Solution.resetSolution: dimension = (cols, planes, rows)).
 * Here the figure is turned upside down (plane 0 on top, so the pyramid stands on its base) and z is
 * flipped for the right-handed space: x = col, y = planes - 1 - plane, z = row. That is a rotation,
 * not a mirror, so the solutions stay valid.
 * A solution hash lists the cell ids of a piece, two digits each, "00" for padding.
 */
// ---- the game's own figures: their solutions are all in data/goals.json, one letter a cell

/** A solution as one letter per cell of the figure, in the order of cells: the piece on it (J = jolly). */
export function layoutOf(cells: Cell[], sol: Solution): string {
  const on = new Map(Object.entries(sol).flatMap(([name, cs]) => cs.map((c): [string, string] => [key(c), name])));
  return cells.map((c) => on.get(key(c)) ?? "-").join("");
}
export function solutionOfLayout(cells: Cell[], layout: string): Solution {
  const sol: Solution = {};
  cells.forEach((c, i) => (sol[layout[i]] ??= []).push(c));
  return sol;
}
/** The figures of data/goals.json, ready to use: the solutions written as letters are read into «stored». */
export function readGoals(data: unknown): Goal[] {
  if (!Array.isArray(data)) return [];
  return data.filter((g: Goal) => g && Array.isArray(g.cells) && g.cells.length)
    .map((g: Goal) => (g.layouts ? { ...g, stored: g.layouts.map((l) => solutionOfLayout(g.cells, l)) } : g));
}
/** Whether the Unity database knows the figure: only its figures have the ids of the cells. */
export const inDatabase = (goal: Goal | null): boolean => !!goal?.ids;

/**
 * A row of the database's solutions table (hash_X ... hash_J: the cell ids of each piece, two digits
 * each, "00" for padding) as {name: cells}, with the goal's cell ids. Null if a piece is missing.
 */
export function solutionFromRow(goal: Pick<Goal, "ids" | "cells">, row: Record<string, unknown>): Solution | null {
  const at = new Map((goal.ids ?? []).map((id, i) => [id, goal.cells[i]]));
  const sol: Solution = {};
  for (const [k, v] of Object.entries(row)) {
    if (!k.startsWith("hash_") || !v) continue;
    // a hash read as a number loses its leading zero (cell ids under 10): "010203040500" -> 10203040500
    let h = String(v).replace(/\D/g, "");
    if (h.length % 2) h = "0" + h;
    const cells = (h.match(/\d\d/g) || []).map(Number).filter((n) => n > 0).map((n) => at.get(n));
    if (cells.length && cells.every(Boolean)) sol[k.slice(5)] = cells as Cell[];
  }
  return Object.keys(sol).length ? sol : null;
}

export function goalsFromUnity(goalRows: Record<string, any>[], solutionRows: Record<string, any>[] = []): Goal[] {
  // a goal may have many stored solutions (rows of the solutions table): all kept, the first is the hint's
  const byGoal = new Map<string, Record<string, any>[]>();
  for (const r of solutionRows) { if (!byGoal.has(r.goal)) byGoal.set(r.goal, []); byGoal.get(r.goal)!.push(r); }
  return goalRows.map((g) => {
    const seeds: unknown[][][] = typeof g.hashSeeds === "string" ? JSON.parse(g.hashSeeds.replace(/\s+/g, " ")) : g.hashSeeds;
    const P = seeds.length;
    const ids = new Map<number, Cell>();
    seeds.forEach((plane, p) =>
      plane.forEach((row, r) =>
        row.forEach((v, c) => { if (Number(v) > 0) ids.set(Number(v), [c, P - 1 - p, r]); })));
    const goal: Goal = {
      name: g.name,
      level: +g.level || 0,
      solutions: +(g["count(goal)"] ?? g.count ?? 0) || 0,
      cells: [...ids.values()],
      ids: [...ids.keys()], // the database's id of each cell, to read solution rows later
      solution: null,
    };
    const stored = (byGoal.get(g.name) || []).map((row) => solutionFromRow(goal, row));
    if (stored.length) goal.solution = stored[0];
    if (stored.length > 1) goal.stored = stored;
    return goal;
  }).sort((a, b) => a.level - b.level);
}

/**
 * The exact-cover problem left by the board: one column per free target cell and per free piece,
 * one row per way a free piece fits. Pieces placed right stay where they are; a free jolly may take
 * any of its forms. Used to count the solutions still possible.
 */
export function coverProblem(game: Game, extra: { piece: Piece; cells: Cell[] } | null = null): { rows: CoverRows; ncol: number } {
  const fixed = game.pieces.filter((p) => p.onBoard && p.state === "ok" && (!extra || p !== extra.piece));
  const taken = new Set<string>();
  for (const p of fixed) for (const c of p.worldCells()) taken.add(key(c));
  // extra: {piece, cells}, a piece taken as already placed on those cells (to test a hint)
  if (extra) { fixed.push(extra.piece); for (const c of extra.cells) taken.add(key(c)); }
  const free = game.pieces.filter((p) => !fixed.includes(p));
  const cellIndex = new Map<string, number>();
  for (const c of game.targetCells) if (!taken.has(key(c))) cellIndex.set(key(c), cellIndex.size);
  const N = cellIndex.size;
  const rows: CoverRows = [];
  free.forEach((p, pi) => {
    const seen = new Set<string>();
    const saved = p.cells;
    const shapes = p.forms ? p.formIndices().map((i) => p.forms![i].cells) : [p.cells];
    for (const cells of shapes) {
      p.setCells(cells);
      for (let r = 0; r < ROTATIONS.length; r++)
        for (const pos of game.targetCells) {
          const ids: number[] = [];
          for (const c of p.worldCells(pos, r)) {
            const i = cellIndex.get(key(c));
            if (i === undefined) break;
            ids.push(i);
          }
          if (ids.length !== cells.length) continue;
          ids.sort((a, b) => a - b);
          const k = ids.join();
          if (seen.has(k)) continue;
          seen.add(k);
          rows.push([N + pi, ...ids]);
        }
    }
    p.setCells(saved);
  });
  return { rows, ncol: N + free.length };
}

/**
 * Counts the exact covers of rows (arrays of column ids) with Knuth's dancing links.
 * Stops after maxNodes search steps: then complete is false and count is only a lower bound.
 * onProgress(count) is called every progressEvery steps.
 */
export function countCovers(
  rows: CoverRows,
  ncol: number,
  { maxNodes = Infinity, limit = Infinity, onProgress = null, progressEvery = 200000, keep = false, all = null }:
    { maxNodes?: number; limit?: number; onProgress?: ((count: number) => void) | null; progressEvery?: number; keep?: boolean; all?: number[][] | null } = {},
): CoverCount {
  if (ncol === 0) return keep ? { count: 1, complete: true, first: [] } : { count: 1, complete: true };
  const n = 1 + ncol + rows.reduce((s, r) => s + r.length, 0);
  const L = new Int32Array(n), R = new Int32Array(n), U = new Int32Array(n), D = new Int32Array(n), C = new Int32Array(n);
  const S = new Int32Array(ncol + 1), rowOf = new Int32Array(n);
  for (let i = 0; i <= ncol; i++) { L[i] = i - 1; R[i] = i + 1; U[i] = D[i] = C[i] = i; }
  L[0] = ncol; R[ncol] = 0;
  let k = ncol + 1;
  for (const [ri, row] of rows.entries()) {
    let first = -1;
    for (const c0 of row) {
      const c = c0 + 1;
      rowOf[k] = ri;
      C[k] = c; U[k] = U[c]; D[k] = c; D[U[c]] = k; U[c] = k; S[c]++;
      if (first < 0) { first = k; L[k] = R[k] = k; }
      else { L[k] = L[first]; R[k] = first; R[L[first]] = k; L[first] = k; }
      k++;
    }
  }
  const cover = (c: number) => {
    L[R[c]] = L[c]; R[L[c]] = R[c];
    for (let i = D[c]; i !== c; i = D[i])
      for (let j = R[i]; j !== i; j = R[j]) { U[D[j]] = U[j]; D[U[j]] = D[j]; S[C[j]]--; }
  };
  const uncover = (c: number) => {
    for (let i = U[c]; i !== c; i = U[i])
      for (let j = L[i]; j !== i; j = L[j]) { S[C[j]]++; U[D[j]] = j; D[U[j]] = j; }
    L[R[c]] = c; R[L[c]] = c;
  };
  let count = 0, nodes = 0, stopped = false, first: number[] | null = null;
  const path: number[] = [];
  const rec = () => {
    if (R[0] === 0) { if (keep && !first) first = path.slice(); all?.push(path.slice()); if (++count >= limit) stopped = true; return; }
    if (++nodes > maxNodes) { stopped = true; return; }
    if (onProgress && nodes % progressEvery === 0) onProgress(count);
    let best = R[0];
    for (let j = R[best]; j !== 0; j = R[j]) if (S[j] < S[best]) best = j;
    if (!S[best]) return;
    cover(best);
    for (let r = D[best]; r !== best && !stopped; r = D[r]) {
      for (let j = R[r]; j !== r; j = R[j]) cover(C[j]);
      path.push(rowOf[r]);
      rec();
      path.pop();
      for (let j = L[r]; j !== r; j = L[j]) uncover(C[j]);
    }
    uncover(best);
  };
  rec();
  const res: CoverCount = { count, complete: !stopped || count >= limit };
  if (keep) res.first = first;
  return res;
}

/**
 * Every way to put one piece in the figure (any jolly form) on cells no other well-placed piece holds.
 * Each: {formIndex, pos, rot, cells}. The place the stored solution gives comes first, then the forms
 * the jolly has now, then the others. Whether a place still leads to a solution is checked apart
 * (coverProblem with extra + countCovers with limit 1).
 */
/** A place for a piece found by hintCandidates (k: its cells as a key; stored: the one of the stored solution). */
export interface Candidate extends Placement { formIndex: number | null; cells: Cell[]; k: string; stored?: boolean }

export function hintCandidates(game: Game, piece: Piece): Candidate[] {
  const taken = new Set<string>();
  for (const p of game.pieces) if (p !== piece && p.onBoard && p.state === "ok") for (const c of p.worldCells()) taken.add(key(c));
  const target = new Set(game.targetCells.map(key));
  const forms: (number | null)[] = piece.isJolly ? piece.formIndices() : [null];
  if (piece.isJolly) forms.sort((a, b) => Number(b === piece.formIndex) - Number(a === piece.formIndex));
  const saved = piece.cells;
  const out: Candidate[] = [], seen = new Set<string>();
  try {
    for (const formIndex of forms) {
      if (formIndex !== null && piece.forms) piece.setCells(piece.forms[formIndex].cells);
      for (let rot = 0; rot < ROTATIONS.length; rot++)
        for (const pos of game.targetCells) {
          const cells = piece.worldCells(pos, rot);
          if (!cells.every((c) => target.has(key(c)) && !taken.has(key(c)))) continue;
          const k = cells.map(key).sort().join("|");
          if (seen.has(k)) continue;
          seen.add(k);
          out.push({ formIndex, pos: pos.slice(), rot, cells, k });
        }
    }
  } finally {
    piece.setCells(saved);
  }
  const step = (hintFromSolution(game, piece) || []).find((s) => s.piece === piece);
  if (step) {
    const saved2 = piece.cells;
    if (step.formIndex != null && piece.forms) piece.setCells(piece.forms[step.formIndex].cells);
    const k = piece.worldCells(step.pos, step.rot).map(key).sort().join("|");
    piece.setCells(saved2);
    const i = out.findIndex((c) => c.k === k);
    if (i >= 0) out[i].stored = true;
    if (i > 0) out.unshift(...out.splice(i, 1));
  }
  return out;
}

/**
 * The ways the pieces can cover exactly these cells (a partial solution seen on the real board).
 * Any subset of the pieces may be used; the jolly takes any of its forms. Returns up to `limit`
 * layouts, each [{piece, pos, rot, formIndex}], and whether the search went through all of them.
 */
export function findLayouts(game: Game, cells: Cell[], { limit = 50, maxNodes = 400000 } = {}): { layouts: Step[][]; complete: boolean } {
  const want = new Set(cells.map(key));
  const order = [...want].sort((a, b) => {
    const p = a.split(",").map(Number), q = b.split(",").map(Number);
    return p[1] - q[1] || p[2] - q[2] || p[0] - q[0];
  });
  // every way each piece fits inside the cells: [{piece, pos, rot, formIndex, keys}]
  type Fit = Step & { keys: string[] };
  const fits = new Map<string, Fit[]>(order.map((k) => [k, []]));
  for (const p of game.pieces) {
    const saved = p.cells, savedPivot = p.pivot;
    const forms: [Cell[], number | null][] = p.forms ? p.forms.map((f, i) => [f.cells, i]) : [[p.cells, null]];
    for (const [shape, formIndex] of forms) {
      p.setCells(shape);
      const seen = new Set<string>();
      for (const k of order) {
        const pos = k.split(",").map(Number);
        for (let r = 0; r < ROTATIONS.length; r++) {
          const ks = p.worldCells(pos, r).map(key);
          if (!ks.every((x) => want.has(x))) continue;
          const id = ks.slice().sort().join("|");
          if (seen.has(id)) continue;
          seen.add(id);
          const pl: Fit = { piece: p, pos, rot: r, formIndex, keys: ks };
          // filed under its first cell in the search order
          const first = order.find((x) => ks.includes(x));
          fits.get(first!)!.push(pl);
        }
      }
    }
    p.setCells(saved);
    p.pivot = savedPivot;
  }
  const layouts: Step[][] = [], used = new Set<Piece>(), covered = new Set<string>(), stack: Fit[] = [];
  let nodes = 0, complete = true;
  const go = (): void => {
    if (layouts.length >= limit) return;
    if (++nodes > maxNodes) { complete = false; return; }
    const next = order.find((k) => !covered.has(k));
    if (!next) { layouts.push(stack.map(({ piece, pos, rot, formIndex }) => ({ piece, pos: pos.slice(), rot, formIndex }))); return; }
    for (const pl of fits.get(next)!) {
      if (used.has(pl.piece) || pl.keys.some((x) => covered.has(x))) continue;
      used.add(pl.piece);
      for (const x of pl.keys) covered.add(x);
      stack.push(pl);
      go();
      stack.pop();
      for (const x of pl.keys) covered.delete(x);
      used.delete(pl.piece);
      if (layouts.length >= limit || !complete) return;
    }
  };
  go();
  return { layouts, complete: complete && layouts.length < limit };
}

/**
 * A whole solution that agrees with a board seen in a photo: the cells that hold a piece (filled)
 * and the ones still empty. Every piece goes either all on filled cells or all on empty ones, so
 * the pieces on the filled cells are a layout of what the player built, and the others finish it.
 * Returns the cover problem and, per row, the placement it stands for.
 */
/** What a row of partialProblem stands for: piece index, place, form, and whether it is on built cells. */
export interface PartialRow { pi: number; pos: Cell; rot: number; formIndex: number | null; built: boolean }

export function partialProblem(game: Game, filled: Cell[], maybe: Cell[] = []): { rows: CoverRows; ncol: number; meta: PartialRow[] } {
  const want = new Set(filled.map(key));
  // cells hidden in the photos: a piece may lie on them as built, or they may still be empty
  const could = new Set([...want, ...maybe.map(key)]);
  const cellIndex = new Map<string, number>();
  for (const c of game.targetCells) cellIndex.set(key(c), cellIndex.size);
  const N = cellIndex.size;
  const rows: CoverRows = [], meta: PartialRow[] = [];
  game.pieces.forEach((p, pi) => {
    const saved = p.cells;
    const forms: [Cell[], number | null][] = p.forms ? p.forms.map((f, i) => [f.cells, i]) : [[p.cells, null]];
    const seen = new Set<string>();
    for (const [shape, formIndex] of forms) {
      p.setCells(shape);
      for (let r = 0; r < ROTATIONS.length; r++)
        for (const pos of game.targetCells) {
          const ks = p.worldCells(pos, r).map(key);
          const ids = ks.map((k) => cellIndex.get(k));
          if (ids.some((i) => i === undefined)) continue;
          const inside = ks.filter((k) => want.has(k)).length;
          // touching what was built: all on cells that could be built; else on no built cell
          if (inside && !ks.every((k) => could.has(k))) continue;
          const id = formIndex + ":" + (ids as number[]).slice().sort((a, b) => a - b).join();
          if (seen.has(id)) continue;
          seen.add(id);
          rows.push([N + pi, ...(ids as number[])]);
          meta.push({ pi, pos: pos.slice(), rot: r, formIndex, built: inside > 0 });
        }
    }
    p.setCells(saved);
  });
  return { rows, ncol: N + game.pieces.length, meta };
}

/**
 * A game already started on a solution: the pieces of the solution all in place but `missing` of
 * them, picked at random, left in the tray. Returns {placed: [{piece, pos, rot, formIndex}], missing:
 * [pieces], jollyForm} (jollyForm: the form the jolly has in the solution), or null.
 */
export function challengeFrom(game: Game, solution: Solution, missing: number, rng: () => number = Math.random):
  { placed: Step[]; missing: Piece[]; jollyForm: number | null } | null {
  const steps: Step[] = [];
  let jollyForm: number | null = null;
  for (const p of game.pieces) {
    const cells = solution[p.isJolly ? "J" : p.name];
    if (!cells) return null;
    let formIndex: number | null = null;
    if (p.isJolly) {
      formIndex = game.jollyFormFor(cells);
      if (formIndex < 0) return null;
      jollyForm = formIndex;
    }
    const saved = p.cells;
    if (p.forms && formIndex !== null) p.setCells(p.forms[formIndex].cells);
    const at = game.placementFor(p, cells);
    p.setCells(saved);
    if (!at) return null;
    steps.push({ piece: p, pos: at.pos, rot: at.rot, formIndex });
  }
  const order = steps.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const n = Math.max(0, Math.min(steps.length, missing));
  const out = new Set(order.slice(0, n));
  return { placed: steps.filter((_, i) => !out.has(i)), missing: steps.filter((_, i) => out.has(i)).map((s) => s.piece), jollyForm };
}

/**
 * A start with n pieces fewer (never less than none): the jolly goes first, as it is laid only when every
 * piece is, then the others at random.
 */
export function fewerPieces(start: Step[], n: number, rng: () => number = Math.random): Step[] {
  const left = start.slice();
  for (let k = Math.min(n, left.length); k > 0; k--) {
    const jolly = left.findIndex((s) => s.piece.isJolly);
    left.splice(jolly >= 0 ? jolly : Math.floor(rng() * left.length), 1);
  }
  return left;
}

/**
 * The database's hash of a piece on these cells of the figure (Unity Mino.getHash): the ids of the
 * cells, 2 digits each, from the lowest; a piece of 4 cubes ends with "00". null if a cell is not
 * in the figure.
 */
export function cellsHash(goal: Pick<Goal, "ids" | "cells"> | null, cells: Cell[]): string | null {
  const goalIds = goal?.ids;
  if (!goalIds) return null;
  const low = [0, 1, 2].map((i) => Math.min(...goal.cells.map((c) => c[i]))); // the board begins at 0 (Game.targetCells)
  const idOf = new Map(goal.cells.map((c, i) => [key(c.map((v, j) => v - low[j])), goalIds[i]]));
  const ids = cells.map((c) => idOf.get(key(c)));
  if (ids.some((id) => id === undefined)) return null;
  const s = (ids as number[]).sort((a, b) => a - b).map((id) => String(id).padStart(2, "0")).join("");
  return cells.length === 4 ? s + "00" : s;
}
/** The database column of a piece: hash_<name>, hash_J for the jolly. */
export const hashColumn = (p: Piece): string => "hash_" + (p.isJolly ? "J" : p.name);
/**
 * The pieces placed right as conditions on the database's solutions ([column, hash] pairs): the
 * solutions that hold every one of them where it lies now (Unity RequestTargetSolutionPreviewGhost).
 * except: a piece left out, wherever it is; goal: the figure as another table has it (its own cell ids).
 */
export function placedHashes(game: Game, except: Piece | null = null, goal: Pick<Goal, "ids" | "cells"> | null = game.goal): [string, string][] {
  const out: [string, string][] = [];
  for (const p of game.pieces) {
    if (p === except || !p.onBoard || p.state !== "ok") continue;
    const h = cellsHash(goal, p.worldCells());
    if (h) out.push([hashColumn(p), h]);
  }
  return out;
}
/** These [column, hash] pairs as more conditions of a question. */
export const solutionsWith = (hashes: [string, string][]): string =>
  hashes.filter(([c, h]) => /^hash_\w+$/.test(c) && /^\d+$/.test(h)).map(([c, h]) => ` AND ${c}='${h}'`).join("");
/** The SQL that counts the database's solutions of the figure holding these [column, hash] pairs. */
export function countSql(goalName: string, hashes: [string, string][] = [], table = "solutions"): string {
  const name = String(goalName).replace(/'/g, "''");
  return `SELECT COUNT(*) AS n FROM ${table} WHERE goal='${name}'${solutionsWith(hashes)}`;
}

/**
 * The empty cells of the figure that cannot be seen from outside: looking along each of the 6 axis
 * directions, a filled cell is always in the way. filled: keys ("x,y,z") of the cells pieces take.
 */
export function hiddenEmptyCells(targetCells: Cell[], filled: Set<string>): Cell[] {
  const lo = [0, 1, 2].map((i) => Math.min(...targetCells.map((c) => c[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...targetCells.map((c) => c[i])));
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const seen = (c: Cell, d: Cell) => {
    const q = c.slice();
    for (;;) {
      q[0] += d[0]; q[1] += d[1]; q[2] += d[2];
      if (q.some((v, i) => v < lo[i] || v > hi[i])) return true;
      if (filled.has(key(q))) return false;
    }
  };
  return targetCells.filter((c) => !filled.has(key(c)) && !dirs.some((d) => seen(c, d)));
}
/** The hidden empty cells of the board now (any piece on the board is in the way). */
export function hiddenEmpty(game: Game): Cell[] {
  const filled = new Set<string>();
  for (const p of game.pieces) if (p.onBoard) for (const c of p.worldCells()) filled.add(key(c));
  return hiddenEmptyCells(game.targetCells, filled);
}
