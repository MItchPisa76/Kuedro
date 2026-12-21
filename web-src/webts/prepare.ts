// A geometry made ready for the canvas renderer (pure, no DOM or three.js; tested in tests/raster.test.mjs):
// its triangles joined into faces, and the long faces cut into pieces about one cell wide.
// The renderer sorts the faces far to near by their middle: that works when the faces are of similar
// size (the cells of the pieces), not with a face five cells long beside a one-cell face.
import { mergeTriangles } from "./raster.js";

export interface Prepared {
  pos: Float32Array; // x, y, z of every corner (the geometry's own, then the new ones)
  uv: Float32Array | null; // u, v of every corner, when the geometry has them
  polys: number[][]; // corner ids of each face, in the triangles' turn
  face: number[]; // for each of polys: the face it was cut from (the pieces of one face get one colour)
}

/**
 * pos: x, y, z per vertex; uv: u, v per vertex or null; index: 3 vertex ids per triangle or null (then the
 * vertices go 3 by 3). maxPolys: no cutting above this many faces (huge meshes stay as they are).
 */
export function prepareGeometry(pos: ArrayLike<number>, uv: ArrayLike<number> | null, index: ArrayLike<number> | null, maxPolys = 20000): Prepared {
  const nv = pos.length / 3;
  const triCount = index ? index.length / 3 : nv / 3;
  const tri = (i: number): [number, number, number] => (index ? [index[i * 3], index[i * 3 + 1], index[i * 3 + 2]] : [i * 3, i * 3 + 1, i * 3 + 2]);
  const sub = (a: number, b: number) => [pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]];
  const normal = (i: number): [number, number, number] => {
    const [a, b, c] = tri(i), u = sub(a, b), v = sub(a, c);
    const n: [number, number, number] = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  };
  const merged = mergeTriangles(triCount, tri, normal);
  const P = Array.from(pos), U = uv ? Array.from(uv) : null;
  const len = (a: number, b: number) => Math.hypot(...sub(a, b));
  // the size of one cell: the widest of the faces' short sides (a face one cell wide and n cells long)
  let unit = 0;
  for (const q of merged)
    if (q.length === 4) unit = Math.max(unit, Math.min(len(q[0], q[1]), len(q[1], q[2])));
  const out: number[][] = [], face: number[] = [];
  const corner = (q: number[], s: number, t: number) => {
    // bilinear point of the quad q (0..1 along q0->q1 and q1->q2)
    const w = [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t];
    for (let k = 0; k < 3; k++) P.push(w[0] * pos[q[0] * 3 + k] + w[1] * pos[q[1] * 3 + k] + w[2] * pos[q[2] * 3 + k] + w[3] * pos[q[3] * 3 + k]);
    if (U && uv) for (let k = 0; k < 2; k++) U.push(w[0] * uv[q[0] * 2 + k] + w[1] * uv[q[1] * 2 + k] + w[2] * uv[q[2] * 2 + k] + w[3] * uv[q[3] * 2 + k]);
    return P.length / 3 - 1;
  };
  const cut = unit > 0 && merged.length <= maxPolys;
  for (let f = 0; f < merged.length; f++) {
    const q = merged[f];
    const nu = cut && q.length === 4 ? Math.max(1, Math.ceil(len(q[0], q[1]) / unit - 0.01)) : 1;
    const nw = cut && q.length === 4 ? Math.max(1, Math.ceil(len(q[1], q[2]) / unit - 0.01)) : 1;
    if (nu === 1 && nw === 1) { out.push(q); face.push(f); continue; }
    const grid: number[][] = [];
    for (let j = 0; j <= nw; j++) {
      grid.push([]);
      for (let i = 0; i <= nu; i++) {
        const s = i / nu, t = j / nw;
        // the quad's own corners stay as they are
        const own = s === 0 && t === 0 ? q[0] : s === 1 && t === 0 ? q[1] : s === 1 && t === 1 ? q[2] : s === 0 && t === 1 ? q[3] : -1;
        grid[j].push(own >= 0 ? own : corner(q, s, t));
      }
    }
    for (let j = 0; j < nw; j++)
      for (let i = 0; i < nu; i++) { out.push([grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]); face.push(f); }
  }
  return { pos: new Float32Array(P), uv: U ? new Float32Array(U) : null, polys: out, face };
}
