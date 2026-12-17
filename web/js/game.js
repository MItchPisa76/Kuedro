// Kuedro game logic: grid, pieces, 24 orientations, placement checks.
// No rendering here, so it can be tested with Node.

/** All 24 proper rotations of the cube, as integer 3x3 matrices (row-major). */
export const ROTATIONS = (() => {
  const mul = (a, b) => {
    const r = new Array(9).fill(0);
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
    const m = queue.shift();
    for (const g of [rx, ry, rz]) {
      const n = mul(g, m);
      const k = n.join();
      if (!seen.has(k)) { seen.set(k, n); queue.push(n); }
    }
  }
  return [...seen.values()];
})();

const ROT_INDEX = new Map(ROTATIONS.map((m, i) => [m.join(), i]));

export function applyRot(m, c) {
  return [
    m[0] * c[0] + m[1] * c[1] + m[2] * c[2],
    m[3] * c[0] + m[4] * c[1] + m[5] * c[2],
    m[6] * c[0] + m[7] * c[1] + m[8] * c[2],
  ];
}

/** Rotation index after turning by +90 degrees around a unit axis ([1,0,0], [0,-1,0], ...). */
export function rotateIndex(rotIndex, axis) {
  const [x, y, z] = axis;
  const s = x + y + z; // +1 or -1
  let g;
  if (x) g = [1, 0, 0, 0, 0, -s, 0, s, 0];
  else if (y) g = [0, 0, s, 0, 1, 0, -s, 0, 0];
  else g = [0, -s, 0, s, 0, 0, 0, 0, 1];
  const m = ROTATIONS[rotIndex];
  const r = new Array(9).fill(0);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) r[i * 3 + j] += g[i * 3 + k] * m[k * 3 + j];
  return ROT_INDEX.get(r.join());
}

const key = (c) => c[0] + "," + c[1] + "," + c[2];

export class Piece {
  constructor(def, index) {
    this.index = index;
    this.name = def.name;
    this.pretty = def.pretty || def.name;
    this.id = def.id;
    this.color = def.color;
    this.isJolly = !!def.isJolly;
    this.forms = def.forms || null; // jolly only
    this.formIndex = 0;
    this.setCells(def.cells);
    this.onBoard = false;
    this.pos = [0, 0, 0];
    this.rot = 0;
    this.state = "tray"; // tray | ok | outside | overlap
  }

  setCells(cells) {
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

  /** Grid cells occupied with the current (or given) position and rotation. */
  worldCells(pos = this.pos, rot = this.rot) {
    const m = ROTATIONS[rot];
    return this.cells.map((c) => {
      const r = applyRot(m, [c[0] - this.pivot[0], c[1] - this.pivot[1], c[2] - this.pivot[2]]);
      return [r[0] + pos[0], r[1] + pos[1], r[2] + pos[2]];
    });
  }
}

export class Game {
  constructor(level) {
    this.dims = level.dims.slice();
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
    this.cellCount = this.dims[0] * this.dims[1] * this.dims[2];
    this.listeners = new Set();
  }

  onChange(fn) { this.listeners.add(fn); }
  emit() { this.evaluate(); for (const fn of this.listeners) fn(this); }

  inside(c) {
    return c[0] >= 0 && c[1] >= 0 && c[2] >= 0 && c[0] < this.dims[0] && c[1] < this.dims[1] && c[2] < this.dims[2];
  }

  /** Map of occupied grid cells -> list of pieces, ignoring `except`. */
  occupancy(except = null) {
    const occ = new Map();
    for (const p of this.pieces) {
      if (!p.onBoard || p === except) continue;
      for (const c of p.worldCells()) {
        const k = key(c);
        if (!occ.has(k)) occ.set(k, []);
        occ.get(k).push(p);
      }
    }
    return occ;
  }

  fits(piece, pos, rot, occ) {
    for (const c of piece.worldCells(pos, rot)) {
      if (!this.inside(c) || occ.has(key(c))) return false;
    }
    return true;
  }

  /** Updates every piece's state (ok / outside / overlap). */
  evaluate() {
    const occ = this.occupancy();
    for (const p of this.pieces) {
      if (!p.onBoard) { p.state = "tray"; continue; }
      let st = "ok";
      for (const c of p.worldCells()) {
        if (!this.inside(c)) { st = "outside"; break; }
        if (occ.get(key(c)).length > 1) st = "overlap";
      }
      p.state = st;
    }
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

  /** Takes a piece from the tray and puts it on the first free spot (Unity: FINDNEWPLACE). */
  placeFromTray(piece) {
    if (piece.onBoard) return;
    const occ = this.occupancy(piece);
    const spot = this.findSpot(piece, occ);
    if (spot) { piece.pos = spot.pos; piece.rot = spot.rot; }
    else {
      // No room: park it above the box, the player moves it.
      piece.rot = 0;
      piece.pos = [Math.floor(this.dims[0] / 2), this.dims[1] + 1, Math.floor(this.dims[2] / 2)];
    }
    piece.onBoard = true;
    this.emit();
  }

  findSpot(piece, occ) {
    for (let y = 0; y < this.dims[1]; y++)
      for (let z = 0; z < this.dims[2]; z++)
        for (let x = 0; x < this.dims[0]; x++)
          for (let r = 0; r < ROTATIONS.length; r++) {
            if (this.fits(piece, [x, y, z], r, occ)) return { pos: [x, y, z], rot: r };
          }
    return null;
  }

  toTray(piece) {
    piece.onBoard = false;
    this.emit();
  }

  clear() {
    for (const p of this.pieces) p.onBoard = false;
    this.emit();
  }

  /** Moves by one cell; refuses to leave the play area by more than a few cells. */
  move(piece, axis) {
    const np = [piece.pos[0] + axis[0], piece.pos[1] + axis[1], piece.pos[2] + axis[2]];
    const lim = 3;
    const cells = piece.worldCells(np);
    for (const c of cells)
      for (let i = 0; i < 3; i++)
        if (c[i] < -lim || c[i] >= this.dims[i] + lim) return false;
    piece.pos = np;
    this.emit();
    return true;
  }

  rotate(piece, axis) {
    piece.rot = rotateIndex(piece.rot, axis);
    this.emit();
    return true;
  }

  /** Jolly: switch to another form, keeping position and rotation. */
  setJollyForm(formIndex) {
    const j = this.jolly;
    if (!j) return;
    j.formIndex = formIndex;
    j.setCells(j.forms[formIndex].cells);
    this.emit();
  }
}

/**
 * Exact-cover solver (Knuth's Algorithm X). Keeps the pieces already placed correctly,
 * tries every jolly form if the jolly is not on the board yet.
 * Returns [{piece, pos, rot, formIndex}] for the missing pieces, or null.
 */
export function solve(game, maxNodes = 300000) {
  const D = game.dims;
  const N = D[0] * D[1] * D[2];
  const idx = (c) => c[0] + D[0] * (c[1] + D[1] * c[2]);
  const fixed = game.pieces.filter((p) => p.onBoard && p.state === "ok");
  const taken = new Set();
  for (const p of fixed) for (const c of p.worldCells()) taken.add(idx(c));
  const free = game.pieces.filter((p) => !fixed.includes(p));

  const jolly = game.jolly;
  const formsToTry = jolly && free.includes(jolly) ? jolly.forms.map((_, i) => i) : [jolly ? jolly.formIndex : 0];
  const savedForm = jolly ? jolly.formIndex : 0;

  try {
    for (const form of formsToTry) {
      if (jolly && free.includes(jolly)) jolly.setCells(jolly.forms[form].cells);
      const rows = [];
      free.forEach((p, pi) => {
        const seen = new Set();
        for (let r = 0; r < ROTATIONS.length; r++) {
          for (let x = -3; x < D[0] + 3; x++)
            for (let y = -3; y < D[1] + 3; y++)
              for (let z = -3; z < D[2] + 3; z++) {
                const cells = p.worldCells([x, y, z], r);
                if (!cells.every((c) => game.inside(c))) continue;
                const ids = cells.map(idx);
                if (ids.some((i) => taken.has(i))) continue;
                const k = ids.slice().sort((a, b) => a - b).join();
                if (seen.has(k)) continue;
                seen.add(k);
                rows.push({ pi, pos: [x, y, z], rot: r, cols: [N + pi, ...ids] });
              }
        }
      });
      const ncol = N + free.length;
      const colRows = Array.from({ length: ncol }, () => []);
      rows.forEach((row, i) => row.cols.forEach((c) => colRows[c].push(i)));
      const active = new Uint8Array(rows.length).fill(1);
      const covered = new Uint8Array(ncol);
      for (const t of taken) covered[t] = 1;
      const sol = [];
      let nodes = 0;
      const rec = () => {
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
          const removed = [];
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
    if (jolly) jolly.setCells(jolly.forms[savedForm].cells);
  }
}

/**
 * Builds a level from the rows of the Unity "blocks" table, the same columns
 * customize.ImportFromDB reads: [name, index, pretty, v, u, h, map, info].
 * map is h x u x v of 0/1 (Mino.reloadFromFSDATA: coords = (u, h, v)); info may hold {color:[r,g,b]}.
 * Unity's z is flipped for three.js. Pieces with index 13 are jolly forms.
 */
export function levelFromUnityBlocks(rows, dims) {
  const pieces = [], jollyForms = [];
  for (const row of rows) {
    const [name, index, pretty, v, u, h] = row;
    const map = typeof row[6] === "string" ? JSON.parse(row[6]) : row[6];
    let info = row[7];
    if (typeof info === "string") { try { info = JSON.parse(info); } catch { info = null; } }
    const cells = [];
    for (let hh = 0; hh < +h; hh++)
      for (let uu = 0; uu < +u; uu++)
        for (let vv = 0; vv < +v; vv++)
          if (+map[hh][uu][vv] === 1) cells.push([uu, hh, -vv]);
    const color = info && Array.isArray(info.color)
      ? info.color.slice(0, 3)
      : [0.2 + Math.random() * 0.8, 0.2 + Math.random() * 0.8, 0.2 + Math.random() * 0.8];
    const id = +index;
    if (id === 13) jollyForms.push({ name, color, cells });
    else pieces.push({ name, pretty, id, color, cells });
  }
  pieces.sort((a, b) => a.id - b.id);
  return { name: "server", dims, pieces, jollyForms };
}
