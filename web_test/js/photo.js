// Photo of a real board: the four corners the player marks map the picture onto the grid seen from
// above; each cell is sampled, and the cells split in two groups by colour (pieces / empty).

/** The 3x3 projective map taking the 4 points src to dst ([[x,y] x 4]), as a flat array of 9. */
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gaussian elimination with partial pivoting
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    if (Math.abs(A[c][c]) < 1e-12) return null;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  return [...b.map((v, i) => v / A[i][i]), 1];
}
export function project(H, [x, y]) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

/** Mean colour (0..1) of the middle of a grid cell (col, row of cols x rows) in the picture. */
export function sampleCell(img, H, col, row, cols, rows) {
  let r = 0, g = 0, bl = 0, n = 0;
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const [x, y] = project(H, [(col + 0.25 + i * 0.125) / cols, (row + 0.25 + j * 0.125) / rows]);
      const px = Math.round(x), py = Math.round(y);
      if (px < 0 || py < 0 || px >= img.width || py >= img.height) continue;
      const o = (py * img.width + px) * 4;
      r += img.data[o]; g += img.data[o + 1]; bl += img.data[o + 2]; n++;
    }
  return n ? [r / n / 255, g / n / 255, bl / n / 255] : [0, 0, 0];
}

const hue = ([r, g, b]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const hueGap = (a, b) => { const d = Math.abs(hue(a) - hue(b)); return Math.min(d, 360 - d); };
const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
/**
 * Splits colours in two groups (2-means). The group taken as "pieces" is the more saturated one
 * (coloured wood against the paler box); returns a boolean per colour.
 */
export function splitColours(cols) {
  if (cols.length < 2) return cols.map(() => false);
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const bySat = cols.map((c, i) => [sat(c), i]).sort((a, b) => a[0] - b[0]);
  let m = [cols[bySat[0][1]].slice(), cols[bySat[bySat.length - 1][1]].slice()];
  let g = [];
  for (let it = 0; it < 20; it++) {
    g = cols.map((c) => d2(c, m[1]) < d2(c, m[0]));
    const next = [0, 1].map((k) => {
      const sel = cols.filter((_, i) => g[i] === (k === 1));
      return sel.length ? [0, 1, 2].map((i) => sel.reduce((s, c) => s + c[i], 0) / sel.length) : m[k];
    });
    m = next;
  }
  // two groups too alike: all one kind (an empty board or a full one), told by saturation
  if (Math.sqrt(d2(m[0], m[1])) < 0.08) { const s = sat(m[1]) > 0.35; return cols.map(() => s); }
  // both groups the same strong colour (lit and shaded faces of the same wood, the logo, the
  // grooves): all pieces. The paler group must be clearly paler, or of another hue, to be the box.
  if (sat(m[0]) > 0.45 && sat(m[1]) > 0.45 && hueGap(m[0], m[1]) < 25) return cols.map(() => true);
  return sat(m[1]) >= sat(m[0]) ? g : g.map((x) => !x);
}

/**
 * The camera of a photo taken at an angle, from the four corners of the figure's base marked on it.
 * The base is the plane Y = 0 in cell units: H maps (X, Z) on it to the picture. With square pixels
 * and the optical centre in the middle of the picture, H fixes the focal length and the pose (the
 * two plane axes must come out at right angles and of the same length). fScale fine-tunes the
 * focal length by hand. Returns project([X, Y, Z]) -> [x, y] in the picture, Y going up from the
 * table toward the camera, or null when the corners give no camera.
 */
export function cameraFromBase(H, width, height, fScale = 1, size = [4, 4]) {
  const cx = width / 2, cy = height / 2;
  // move the optical centre to the origin
  const h = [H[0] - cx * H[6], H[1] - cx * H[7], H[2] - cx * H[8], H[3] - cy * H[6], H[4] - cy * H[7], H[5] - cy * H[8], H[6], H[7], H[8]];
  const [a1, a2, a3, b1, b2, b3, c1, c2, c3] = h;
  // columns of h: (a1, b1, c1) for X, (a2, b2, c2) for Z
  const cands = [];
  if (Math.abs(c1 * c2) > 1e-12) cands.push(-(a1 * a2 + b1 * b2) / (c1 * c2));
  if (Math.abs(c1 * c1 - c2 * c2) > 1e-12) cands.push((a2 * a2 + b2 * b2 - a1 * a1 - b1 * b1) / (c1 * c1 - c2 * c2));
  const good = cands.filter((v) => v > 0 && Number.isFinite(v));
  let f = good.length ? Math.sqrt(good.reduce((s, v) => s + v, 0) / good.length) : 1.2 * Math.max(width, height);
  // a focal length far off (corners almost square on to the camera) is not to be trusted
  if (!(f > 0.3 * Math.max(width, height) && f < 8 * Math.max(width, height))) f = 1.2 * Math.max(width, height);
  f *= fScale;
  const col = (i) => [h[i] / f, h[3 + i] / f, h[6 + i]];
  const n = (v) => Math.hypot(...v);
  const r1 = col(0), r2 = col(1), t0 = col(2);
  const lam = 2 / (n(r1) + n(r2));
  const R1 = r1.map((v) => v * lam), R2 = r2.map((v) => v * lam), t = t0.map((v) => v * lam);
  let R3 = [R1[1] * R2[2] - R1[2] * R2[1], R1[2] * R2[0] - R1[0] * R2[2], R1[0] * R2[1] - R1[1] * R2[0]];
  const l3 = n(R3) || 1;
  R3 = R3.map((v) => v / l3);
  // the camera is in front (t's depth positive) and above the table: up is the side it stands on
  const sgnT = t[2] < 0 ? -1 : 1;
  let T = t.map((v) => v * sgnT), A = R1.map((v) => v * sgnT), B = R2.map((v) => v * sgnT);
  const camN = -(R3[0] * T[0] + R3[1] * T[1] + R3[2] * T[2]);
  let U = R3.map((v) => v * (camN >= 0 ? 1 : -1));
  // A photo from far away is nearly flat: then the corners hardly tell a base tilted one way from
  // one tilted the other (like a Necker cube), and a small error in the marks gives the wrong one,
  // with "up" pointing down the picture. Photos are taken from above, so up must go up: if not,
  // the camera is fitted again to the corners with that rule.
  const upOf = (A, B, U, T) => {
    const m = [size[0] / 2, size[1] / 2];
    const a = [0, 1, 2].map((i) => m[0] * A[i] + m[1] * B[i] + T[i]), b = a.map((v, i) => v + U[i]);
    return b[1] / b[2] < a[1] / a[2];
  };
  if (!upOf(A, B, U, T)) {
    const fit = fitCamera(H, cx, cy, size, fScale === 1 ? null : f * 4);
    if (fit) ({ f, A, B, U, T } = fit);
  }
  const project = ([X, Y, Z]) => {
    const p = [0, 1, 2].map((i) => X * A[i] + Z * B[i] + Y * U[i] + T[i]);
    if (p[2] <= 1e-9) return null;
    return [cx + (f * p[0]) / p[2], cy + (f * p[1]) / p[2]];
  };
  // back from the picture: the ray through a pixel, in figure units (inverse of [A B U])
  const m = [A, B, U];
  const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[1][0] * (m[0][1] * m[2][2] - m[0][2] * m[2][1]) + m[2][0] * (m[0][1] * m[1][2] - m[0][2] * m[1][1]);
  const solve3 = (v) => {
    // Cramer: v = a*A + b*B + c*U
    const d = (c0, c1, c2) => c0[0] * (c1[1] * c2[2] - c1[2] * c2[1]) - c1[0] * (c0[1] * c2[2] - c0[2] * c2[1]) + c2[0] * (c0[1] * c1[2] - c0[2] * c1[1]);
    return [d(v, B, U) / det, d(A, v, U) / det, d(A, B, v) / det];
  };
  const toFig = ([a, b, c]) => [a, c, b]; // (X, Z, Y) -> [X, Y, Z]
  const eye = toFig(solve3(T.map((v) => -v)));
  const ray = (x, y) => ({ from: eye, dir: toFig(solve3([(x - cx) / f, (y - cy) / f, 1])) });
  return { f, project, ray };
}

/** Rotation matrix (rows) from a rotation vector. */
function rotation([a, b, g]) {
  const t = Math.hypot(a, b, g) || 1e-12, k = [a / t, b / t, g / t], C = Math.cos(t), S = Math.sin(t), V = 1 - C;
  return [
    [C + k[0] * k[0] * V, k[0] * k[1] * V - k[2] * S, k[0] * k[2] * V + k[1] * S],
    [k[1] * k[0] * V + k[2] * S, C + k[1] * k[1] * V, k[1] * k[2] * V - k[0] * S],
    [k[2] * k[0] * V - k[1] * S, k[2] * k[1] * V + k[0] * S, C + k[2] * k[2] * V],
  ];
}

/** Downhill simplex (Nelder-Mead) minimum of f from x0. */
function simplex(f, x0, steps, iters) {
  const n = x0.length;
  let s = [x0];
  for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += steps[i]; s.push(x); }
  let v = s.map(f);
  for (let it = 0; it < iters; it++) {
    const o = v.map((_, i) => i).sort((a, b) => v[a] - v[b]);
    s = o.map((i) => s[i]); v = o.map((i) => v[i]);
    const m = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) m[j] += s[i][j] / n;
    const at = (t) => m.map((x, j) => x + t * (s[n][j] - x));
    const r = at(-1), fr = f(r);
    if (fr < v[0]) { const e = at(-2), fe = f(e); if (fe < fr) { s[n] = e; v[n] = fe; } else { s[n] = r; v[n] = fr; } }
    else if (fr < v[n - 1]) { s[n] = r; v[n] = fr; }
    else {
      const k = at(0.5), fk = f(k);
      if (fk < v[n]) { s[n] = k; v[n] = fk; }
      else for (let i = 1; i <= n; i++) { s[i] = s[i].map((x, j) => s[0][j] + 0.5 * (x - s[0][j])); v[i] = f(s[i]); }
    }
  }
  const i = v.indexOf(Math.min(...v));
  return { x: s[i], cost: v[i] };
}

/**
 * The camera fitted to the base corners (as H gives them) by search, keeping the camera above the
 * table: up from the base goes up the picture. fixedF keeps the focal length given.
 */
function fitCamera(H, cx, cy, size, fixedF) {
  const corners = [[0, 0], [size[0], 0], [size[0], size[1]], [0, size[1]]];
  const seen = corners.map((c) => project(H, c));
  const scale = Math.max(...seen.map((p) => Math.hypot(p[0] - seen[0][0], p[1] - seen[0][1]))) || 1;
  const parts = (x) => {
    const R = rotation(x.slice(0, 3)), T = x.slice(3, 6), f = Math.exp(x[6]);
    return { f, A: [R[0][0], R[1][0], R[2][0]], U: [R[0][1], R[1][1], R[2][1]], B: [R[0][2], R[1][2], R[2][2]], T };
  };
  const cost = (x) => {
    const { f, A, B, U, T } = parts(x);
    let e = 0;
    const at = (X, Y, Z) => {
      const q = [0, 1, 2].map((i) => X * A[i] + Y * U[i] + Z * B[i] + T[i]);
      return q[2] > 0.05 ? [cx + (f * q[0]) / q[2], cy + (f * q[1]) / q[2]] : null;
    };
    for (let i = 0; i < 4; i++) {
      const q = at(corners[i][0], 0, corners[i][1]);
      if (!q) return 1e12;
      e += ((q[0] - seen[i][0]) ** 2 + (q[1] - seen[i][1]) ** 2) / (scale * scale);
    }
    const a = at(size[0] / 2, 0, size[1] / 2), b = at(size[0] / 2, 1, size[1] / 2);
    if (!a || !b || b[1] >= a[1]) e += 1e3;
    return e;
  };
  // the focal length is not searched with the rest (it runs off to a flat camera): a few are tried
  let best = null;
  const d = 3 * Math.max(...size);
  for (const fk of fixedF ? [fixedF] : [1.5, 3, 6, 12, 30].map((k) => k * scale)) {
    for (let k = 0; k < 8; k++) {
      const dist = (d * fk) / scale; // far enough for the base to look its size
      const r = simplex((x) => cost([...x, Math.log(fk)]), [0.9, k * 0.785, 0, -size[0] / 2, 0, dist], [0.3, 0.4, 0.3, 1, 1, dist / 3], 1200);
      if (!best || r.cost < best.cost) best = { cost: r.cost, x: [...r.x, Math.log(fk)] };
    }
  }
  if (!best || best.cost > 1e-3) return null; // no camera above the table fits the corners
  return parts(best.x);
}

/** Mean colour of the 3 x 3 pixels around (x, y), or null outside the picture. */
function pixel(img, x, y) {
  const px = Math.round(x), py = Math.round(y);
  if (px < 1 || py < 1 || px >= img.width - 1 || py >= img.height - 1) return null;
  let r = 0, g = 0, b = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const o = ((py + j) * img.width + px + i) * 4;
      r += img.data[o]; g += img.data[o + 1]; b += img.data[o + 2];
    }
  return [r / 2295, g / 2295, b / 2295];
}

/**
 * Which cubes of the figure hold a piece, from photos at an angle (space carving). Each cube is
 * looked at in each photo at a few points inside it; the colours of a photo split in two groups
 * (pieces / the rest). A cube stays only where, in every photo that sees it, most of its points fall
 * on the pieces' colour: what one photo cannot tell (a cube hidden behind a piece) another one can.
 * views: [{img: ImageData, project}]; cubes: [{key, at: [X, Y, Z]}] (the cube's lower corner).
 */
export function carve(views, cubes) {
  return analyse(views, cubes).hull;
}
/**
 * As carve, and also which of the cubes kept are sure: seen on the pieces' colour along a ray that
 * crosses no other cube kept (nothing else could make that pixel). The others may be empty or not.
 * Returns {hull, sure} (keys).
 */
export function analyse(views, cubes) {
  const inner = [[0.5, 0.5, 0.5], [0.22, 0.5, 0.5], [0.78, 0.5, 0.5], [0.5, 0.22, 0.5], [0.5, 0.78, 0.5], [0.5, 0.5, 0.22], [0.5, 0.5, 0.78]];
  const kept = cubes.map(() => true);
  for (const v of views) {
    const cols = [], owner = [];
    cubes.forEach((c, ci) => {
      for (const o of inner) {
        const q = v.project([c.at[0] + o[0], c.at[1] + o[1], c.at[2] + o[2]]);
        const col = q && pixel(v.img, q[0], q[1]);
        if (col) { cols.push(col); owner.push(ci); }
      }
    });
    if (!cols.length) continue;
    const on = splitColours(cols);
    const n = new Array(cubes.length).fill(0), hit = new Array(cubes.length).fill(0);
    owner.forEach((ci, k) => { n[ci]++; if (on[k]) hit[ci]++; });
    cubes.forEach((_, ci) => { if (n[ci] >= 3 && hit[ci] / n[ci] < 0.5) kept[ci] = false; });
  }
  let hull = cubes.filter((_, ci) => kept[ci]);
  // Then the faces: a cube's top and its two sides show different shades. Along a line of sight the
  // first cube of the hull would be seen through one face; where the picture shows another face's
  // shade that cube is empty (what is seen is further on). The shade of each face is learnt from the
  // lines of sight that meet one cube only. Repeated while cubes go.
  const looks = views.filter((v) => v.ray).map((v) => {
    const pts = [];
    hull.forEach((c) => {
      for (const o of inner) {
        const Q = [c.at[0] + o[0], c.at[1] + o[1], c.at[2] + o[2]];
        const q = v.project(Q);
        const col = q && pixel(v.img, q[0], q[1]);
        if (col) { const { dir } = v.ray(q[0], q[1]); const l = Math.hypot(...dir) || 1; pts.push({ c, Q, col, dir: dir.map((d) => d / l) }); }
      }
    });
    const on = pts.length ? splitColours(pts.map((p) => p.col)) : [];
    return pts.filter((_, k) => on[k]);
  });
  /** The cubes of the hull along a line of sight, nearest the camera first, with the face it enters by. */
  const along = (at, Q, dir) => {
    const out = [];
    let prev = null;
    for (let tt = -16; tt <= 16; tt += 0.05) {
      const P = Q.map((p, i) => p + dir[i] * tt), cell = P.map(Math.floor), key = cell.join();
      if (prev && key !== prev.key && at.has(key) && !out.some((x) => x.key === key)) {
        let ax = 0;
        for (let i = 0; i < 3; i++) if (cell[i] !== prev.cell[i]) ax = i;
        out.push({ key, face: ax * 2 + (dir[ax] > 0 ? 0 : 1) }); // entered from the low side (0) or the high side (1)
      }
      prev = { key, cell };
    }
    return out;
  };
  let sure = new Set();
  for (let round = 0; round < 6; round++) {
    const at = new Map(hull.map((c) => [c.at.join(), c]));
    const seen = [];
    looks.forEach((pts, vi) => pts.forEach((p) => { if (at.has(p.c.at.join())) seen.push({ vi, p, hits: along(at, p.Q, p.dir) }); }));
    // sure: a line of sight with one cube only, at least twice
    const once = new Map();
    for (const s of seen) if (s.hits.length === 1) once.set(s.hits[0].key, (once.get(s.hits[0].key) || 0) + 1);
    sure = new Set([...once].filter(([, n]) => n >= 2).map(([k]) => at.get(k).key));
    // the shade of each face, per photo: the median colour of the lines of sight entering the first
    // cube by that face (most of the first cubes are full, so the median holds)
    const byFace = new Map();
    for (const s of seen) if (s.hits.length) {
      const id = s.vi + ":" + s.hits[0].face;
      if (!byFace.has(id)) byFace.set(id, []);
      byFace.get(id).push(s.p.col);
    }
    const med = (xs) => { const v = xs.slice().sort((a, b) => a - b); return v[v.length >> 1]; };
    const mean = new Map([...byFace].filter(([, cs]) => cs.length >= 8).map(([id, cs]) => [id, [0, 1, 2].map((i) => med(cs.map((c) => c[i])))]));
    const shade = byFace;
    const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    const empty = new Map(), full = new Map(), emptyIn = new Map();
    for (const s of seen) {
      if (s.hits.length < 2) continue;
      const first = s.hits[0], own = mean.get(s.vi + ":" + first.face);
      if (!own) continue;
      let best = null, bd = Infinity;
      for (const [id, m] of mean) if (id.startsWith(s.vi + ":")) { const d = d2(m, s.p.col); if (d < bd) { bd = d; best = id; } }
      const dOwn = d2(own, s.p.col);
      if (best !== s.vi + ":" + first.face && dOwn > 2.5 * bd + 0.002) {
        empty.set(first.key, (empty.get(first.key) || 0) + 1);
        if (!emptyIn.has(first.key)) emptyIn.set(first.key, new Set());
        emptyIn.get(first.key).add(s.vi);
      }
      else full.set(first.key, (full.get(first.key) || 0) + 1);
    }
    // only with two photos at least: one photo alone may be fooled by its light
    if (looks.length < 2) break;
    const gone = new Set([...empty].filter(([k, n]) => n >= 3 && n > 1.5 * (full.get(k) || 0) && !sure.has(at.get(k).key)).map(([k]) => k));
    if (!gone.size) break;
    hull = hull.filter((c) => !gone.has(c.at.join()));
  }
  return { hull: hull.map((c) => c.key), sure: [...sure] };
}
