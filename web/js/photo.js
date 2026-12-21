// Photo of a real board: the four corners the player marks map the picture onto the grid seen from
// above; each cell is sampled, and the cells split in two groups by colour (pieces / empty).
/** The 3x3 projective map taking the 4 points src to dst ([[x,y] x 4]), as a flat array of 9. */
export function homography(src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
        const [x, y] = src[i], [u, v] = dst[i];
        A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
        b.push(u);
        A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
        b.push(v);
    }
    // Gaussian elimination with partial pivoting
    for (let c = 0; c < 8; c++) {
        let p = c;
        for (let r = c + 1; r < 8; r++)
            if (Math.abs(A[r][c]) > Math.abs(A[p][c]))
                p = r;
        [A[c], A[p]] = [A[p], A[c]];
        [b[c], b[p]] = [b[p], b[c]];
        if (Math.abs(A[c][c]) < 1e-12)
            return null;
        for (let r = 0; r < 8; r++) {
            if (r === c)
                continue;
            const f = A[r][c] / A[c][c];
            if (!f)
                continue;
            for (let k = c; k < 8; k++)
                A[r][k] -= f * A[c][k];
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
            if (px < 0 || py < 0 || px >= img.width || py >= img.height)
                continue;
            const o = (py * img.width + px) * 4;
            r += img.data[o];
            g += img.data[o + 1];
            bl += img.data[o + 2];
            n++;
        }
    return n ? [r / n / 255, g / n / 255, bl / n / 255] : [0, 0, 0];
}
const hue = ([r, g, b]) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d)
        return 0;
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
};
const hueGap = (a, b) => { const d = Math.abs(hue(a) - hue(b)); return Math.min(d, 360 - d); };
const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
/**
 * Splits colours in two groups (2-means). The group taken as "pieces" is the more saturated one
 * (coloured wood against the paler box); returns a boolean per colour.
 */
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
/** Two groups of colours (2-means), seeded with the palest and the most saturated: { g, m }. */
function twoMeans(cols) {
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
    return { g, m };
}
export function splitColours(cols) {
    if (cols.length < 2)
        return cols.map(() => false);
    const { g, m } = twoMeans(cols);
    // two groups too alike: all one kind (an empty board or a full one), told by saturation
    if (Math.sqrt(d2(m[0], m[1])) < 0.08) {
        const s = sat(m[1]) > 0.35;
        return cols.map(() => s);
    }
    // both groups the same strong colour (lit and shaded faces of the same wood, the logo, the
    // grooves): all pieces. The paler group must be clearly paler, or of another hue, to be the box.
    if (sat(m[0]) > 0.45 && sat(m[1]) > 0.45 && hueGap(m[0], m[1]) < 25)
        return cols.map(() => true);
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
export function cameraFromBase(H, width, height, fScale = 1, size = [4, 4], quick = false) {
    const cx = width / 2, cy = height / 2;
    // move the optical centre to the origin
    const h = [H[0] - cx * H[6], H[1] - cx * H[7], H[2] - cx * H[8], H[3] - cy * H[6], H[4] - cy * H[7], H[5] - cy * H[8], H[6], H[7], H[8]];
    const [a1, a2, a3, b1, b2, b3, c1, c2, c3] = h;
    // columns of h: (a1, b1, c1) for X, (a2, b2, c2) for Z
    const cands = [];
    if (Math.abs(c1 * c2) > 1e-12)
        cands.push(-(a1 * a2 + b1 * b2) / (c1 * c2));
    if (Math.abs(c1 * c1 - c2 * c2) > 1e-12)
        cands.push((a2 * a2 + b2 * b2 - a1 * a1 - b1 * b1) / (c1 * c1 - c2 * c2));
    const good = cands.filter((v) => v > 0 && Number.isFinite(v));
    let f = good.length ? Math.sqrt(good.reduce((s, v) => s + v, 0) / good.length) : 1.2 * Math.max(width, height);
    // a focal length far off (corners almost square on to the camera) is not to be trusted
    if (!(f > 0.3 * Math.max(width, height) && f < 8 * Math.max(width, height)))
        f = 1.2 * Math.max(width, height);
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
        if (quick)
            return null; // no search: a camera below the table is no answer
        const fit = fitCamera(H, cx, cy, size, fScale === 1 ? null : f * 4);
        if (fit)
            ({ f, A, B, U, T } = fit);
    }
    const project = ([X, Y, Z]) => {
        const p = [0, 1, 2].map((i) => X * A[i] + Z * B[i] + Y * U[i] + T[i]);
        if (p[2] <= 1e-9)
            return null;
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
    return { f, project, ray, pose: { f, A, B, U, T } };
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
    for (let i = 0; i < n; i++) {
        const x = x0.slice();
        x[i] += steps[i];
        s.push(x);
    }
    let v = s.map(f);
    for (let it = 0; it < iters; it++) {
        const o = v.map((_, i) => i).sort((a, b) => v[a] - v[b]);
        s = o.map((i) => s[i]);
        v = o.map((i) => v[i]);
        const m = new Array(n).fill(0);
        for (let i = 0; i < n; i++)
            for (let j = 0; j < n; j++)
                m[j] += s[i][j] / n;
        const at = (t) => m.map((x, j) => x + t * (s[n][j] - x));
        const r = at(-1), fr = f(r);
        if (fr < v[0]) {
            const e = at(-2), fe = f(e);
            if (fe < fr) {
                s[n] = e;
                v[n] = fe;
            }
            else {
                s[n] = r;
                v[n] = fr;
            }
        }
        else if (fr < v[n - 1]) {
            s[n] = r;
            v[n] = fr;
        }
        else {
            const k = at(0.5), fk = f(k);
            if (fk < v[n]) {
                s[n] = k;
                v[n] = fk;
            }
            else
                for (let i = 1; i <= n; i++) {
                    s[i] = s[i].map((x, j) => s[0][j] + 0.5 * (x - s[0][j]));
                    v[i] = f(s[i]);
                }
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
            if (!q)
                return 1e12;
            e += ((q[0] - seen[i][0]) ** 2 + (q[1] - seen[i][1]) ** 2) / (scale * scale);
        }
        const a = at(size[0] / 2, 0, size[1] / 2), b = at(size[0] / 2, 1, size[1] / 2);
        if (!a || !b || b[1] >= a[1])
            e += 1e3;
        return e;
    };
    // the focal length is not searched with the rest (it runs off to a flat camera): a few are tried
    let best = null;
    const d = 3 * Math.max(...size);
    for (const fk of fixedF ? [fixedF] : [1.5, 3, 6, 12, 30].map((k) => k * scale)) {
        for (let k = 0; k < 8; k++) {
            const dist = (d * fk) / scale; // far enough for the base to look its size
            const r = simplex((x) => cost([...x, Math.log(fk)]), [0.9, k * 0.785, 0, -size[0] / 2, 0, dist], [0.3, 0.4, 0.3, 1, 1, dist / 3], 1200);
            if (!best || r.cost < best.cost)
                best = { cost: r.cost, x: [...r.x, Math.log(fk)] };
        }
    }
    if (!best || best.cost > 1e-3)
        return null; // no camera above the table fits the corners
    return parts(best.x);
}
/**
 * A camera above the table fitted to points of the figure ([X, Y, Z], Y up) seen at pixels: its
 * project() and the fit's error (rms, as a share of the points' spread), or null.
 */
function fitPoints(P3, P2, cx, cy) {
    const spread = Math.max(...P2.map((p) => Math.hypot(p[0] - P2[0][0], p[1] - P2[0][1]))) || 1;
    const size = Math.max(...P3.flat()) || 1;
    const make = (x) => {
        const R = rotation(x.slice(0, 3)), T = x.slice(3, 6), f = Math.exp(x[6]);
        return ([X, Y, Z]) => {
            const q = [0, 1, 2].map((i) => R[i][0] * X + R[i][1] * Y + R[i][2] * Z + T[i]);
            return q[2] > 0.05 ? [cx + (f * q[0]) / q[2], cy + (f * q[1]) / q[2]] : null;
        };
    };
    const cost = (x) => {
        const pr = make(x);
        let e = 0;
        for (let i = 0; i < P3.length; i++) {
            const q = pr(P3[i]);
            if (!q)
                return 1e12;
            e += ((q[0] - P2[i][0]) ** 2 + (q[1] - P2[i][1]) ** 2) / (spread * spread);
        }
        const a = pr([size / 2, 0, size / 2]), b = pr([size / 2, 1, size / 2]);
        if (!a || !b || b[1] >= a[1])
            e += 1e3;
        return e;
    };
    let best = null;
    for (const fk of [1.5, 3, 6, 12]) {
        const lf = Math.log(fk * spread);
        for (let k = 0; k < 8; k++) {
            const dist = 3 * size * fk;
            const r = simplex((x) => cost([...x, lf]), [0.9, k * 0.785, 0, -size / 2, 0, dist], [0.3, 0.4, 0.3, 1, 1, dist / 3], 1200);
            if (!best || r.cost < best.cost)
                best = { cost: r.cost, x: [...r.x, lf] };
        }
    }
    // then the focal length free too, from the best
    if (!best)
        return null;
    const r = simplex(cost, best.x, [0.05, 0.05, 0.05, 0.3, 0.3, best.x[5] / 10, 0.2], 1500);
    if (r.cost < best.cost)
        best = r;
    if (best.cost >= 1e3)
        return null;
    return { project: make(best.x), rms: Math.sqrt(best.cost / P3.length) };
}
/** Mean colour of the 3 x 3 pixels around (x, y), or null outside the picture. */
function pixel(img, x, y) {
    const px = Math.round(x), py = Math.round(y);
    if (px < 1 || py < 1 || px >= img.width - 1 || py >= img.height - 1)
        return null;
    let r = 0, g = 0, b = 0;
    for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
            const o = ((py + j) * img.width + px + i) * 4;
            r += img.data[o];
            g += img.data[o + 1];
            b += img.data[o + 2];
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
                if (col) {
                    cols.push(v.mask ? (inMask(v.mask, q[0], q[1]) ? 1 : 0) : col);
                    owner.push(ci);
                }
            }
        });
        if (!cols.length)
            continue;
        // where the photo has a mask of the figure, it says; else the pieces' colour
        const on = v.mask ? cols.map((x) => x === 1) : splitColours(cols);
        const n = new Array(cubes.length).fill(0), hit = new Array(cubes.length).fill(0);
        owner.forEach((ci, k) => { n[ci]++; if (on[k])
            hit[ci]++; });
        cubes.forEach((_, ci) => { if (n[ci] >= 3 && hit[ci] / n[ci] < 0.5)
            kept[ci] = false; });
    }
    let hull = cubes.filter((_, ci) => kept[ci]);
    const looks = views.filter((v) => v.ray).map((v) => {
        const pts = [];
        hull.forEach((c) => {
            for (const o of inner) {
                const Q = [c.at[0] + o[0], c.at[1] + o[1], c.at[2] + o[2]];
                const q = v.project(Q);
                const col = q && pixel(v.img, q[0], q[1]);
                if (col) {
                    const { dir } = v.ray(q[0], q[1]);
                    const l = Math.hypot(...dir) || 1;
                    pts.push({ c, Q, col, dir: dir.map((d) => d / l), m: v.mask ? inMask(v.mask, q[0], q[1]) : null });
                }
            }
        });
        const on = !pts.length ? [] : v.mask ? pts.map((p) => p.m) : splitColours(pts.map((p) => p.col));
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
                for (let i = 0; i < 3; i++)
                    if (cell[i] !== prev.cell[i])
                        ax = i;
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
        looks.forEach((pts, vi) => pts.forEach((p) => { if (at.has(p.c.at.join()))
            seen.push({ vi, p, hits: along(at, p.Q, p.dir) }); }));
        // sure: a line of sight with one cube only, at least twice
        const once = new Map();
        for (const s of seen)
            if (s.hits.length === 1)
                once.set(s.hits[0].key, (once.get(s.hits[0].key) || 0) + 1);
        sure = new Set([...once].filter(([, n]) => n >= 2).map(([k]) => at.get(k).key));
        // the shade of each face, per photo: the median colour of the lines of sight entering the first
        // cube by that face (most of the first cubes are full, so the median holds)
        const byFace = new Map();
        for (const s of seen)
            if (s.hits.length) {
                const id = s.vi + ":" + s.hits[0].face;
                if (!byFace.has(id))
                    byFace.set(id, []);
                byFace.get(id).push(s.p.col);
            }
        const med = (xs) => { const v = xs.slice().sort((a, b) => a - b); return v[v.length >> 1]; };
        const mean = new Map([...byFace].filter(([, cs]) => cs.length >= 8).map(([id, cs]) => [id, [0, 1, 2].map((i) => med(cs.map((c) => c[i])))]));
        const empty = new Map(), full = new Map(), emptyIn = new Map();
        for (const s of seen) {
            if (s.hits.length < 2)
                continue;
            const first = s.hits[0], own = mean.get(s.vi + ":" + first.face);
            if (!own)
                continue;
            let best = null, bd = Infinity;
            for (const [id, m] of mean)
                if (id.startsWith(s.vi + ":")) {
                    const d = d2(m, s.p.col);
                    if (d < bd) {
                        bd = d;
                        best = id;
                    }
                }
            const dOwn = d2(own, s.p.col);
            if (best !== s.vi + ":" + first.face && dOwn > 2.5 * bd + 0.002) {
                empty.set(first.key, (empty.get(first.key) || 0) + 1);
                if (!emptyIn.has(first.key))
                    emptyIn.set(first.key, new Set());
                emptyIn.get(first.key).add(s.vi);
            }
            else
                full.set(first.key, (full.get(first.key) || 0) + 1);
        }
        // only with two photos at least: one photo alone may be fooled by its light
        if (looks.length < 2)
            break;
        const gone = new Set([...empty].filter(([k, n]) => n >= 3 && n > 1.5 * (full.get(k) || 0) && !sure.has(at.get(k).key)).map(([k]) => k));
        if (!gone.size)
            break;
        hull = hull.filter((c) => !gone.has(c.at.join()));
    }
    return { hull: hull.map((c) => c.key), sure: [...sure] };
}
/**
 * Where the figure is in a photo, on a coarse grid: plain patches of strong colour (the wood, and
 * the box it stands in), not the pale or printed table around (a printed cloth is not plain: its
 * blocks vary, or differ from their neighbours). The edges between faces and pieces are bridged,
 * the patch largest and nearest the middle kept, its holes filled. Returns { mask, w, h, step } or null.
 */
export function pieceMask(img, size = 200) {
    const step = Math.max(2, Math.round(Math.max(img.width, img.height) / size));
    const w = Math.floor(img.width / step), h = Math.floor(img.height / step);
    const mean = new Float32Array(w * h * 3), dev = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const cs = [];
            for (let j = 0; j < 4; j++)
                for (let i = 0; i < 4; i++) {
                    const px = x * step + Math.floor(((i + 0.5) * step) / 4), py = y * step + Math.floor(((j + 0.5) * step) / 4);
                    const o = (py * img.width + px) * 4;
                    cs.push([img.data[o] / 255, img.data[o + 1] / 255, img.data[o + 2] / 255]);
                }
            const m = [0, 1, 2].map((k) => cs.reduce((t, c) => t + c[k], 0) / cs.length);
            const p = y * w + x;
            mean.set(m, p * 3);
            dev[p] = Math.sqrt(cs.reduce((t, c) => t + d2(c, m), 0) / cs.length);
        }
    const col = (p) => [mean[p * 3], mean[p * 3 + 1], mean[p * 3 + 2]];
    const near = (p, q) => Math.sqrt(d2(col(p), col(q)));
    let on = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) {
        if (dev[p] > 0.06 || sat(col(p)) < 0.3)
            continue;
        const x = p % w, y = (p - x) / w;
        let alike = 0, all = 0;
        for (let j = -2; j <= 2; j++)
            for (let i = -2; i <= 2; i++) {
                const xx = x + i, yy = y + j;
                if (xx < 0 || yy < 0 || xx >= w || yy >= h)
                    continue;
                all++;
                if (near(p, yy * w + xx) < 0.12)
                    alike++;
            }
        if (alike >= 0.4 * all)
            on[p] = 1;
    }
    const morph = (m, r, grow) => {
        const o = new Uint8Array(w * h);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                let v = grow ? 0 : 1;
                for (let j = -r; j <= r && v === (grow ? 0 : 1); j++)
                    for (let i = -r; i <= r; i++) {
                        const xx = x + i, yy = y + j, b2 = xx >= 0 && yy >= 0 && xx < w && yy < h ? m[yy * w + xx] : 0;
                        if (grow ? b2 : !b2) {
                            v = grow ? 1 : 0;
                            break;
                        }
                    }
                o[y * w + x] = v;
            }
        return o;
    };
    const plain = morph(on, 1, false); // plain and not a speck: where a jump may land
    on = morph(plain, 1, true); // specks gone
    on = morph(morph(on, 3, true), 3, false); // the edges between faces and pieces bridged
    const lab = new Int32Array(w * h).fill(-1);
    let best = -1, bestScore = 0, bestN = 0;
    for (let s0 = 0, id = 0; s0 < w * h; s0++) {
        if (!on[s0] || lab[s0] >= 0)
            continue;
        const st = [s0];
        lab[s0] = id;
        let n = 0, cx = 0, cy = 0;
        while (st.length) {
            const p = st.pop(), x = p % w, y = (p - x) / w;
            n++;
            cx += x;
            cy += y;
            for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1])
                if (q >= 0 && on[q] && lab[q] < 0) {
                    lab[q] = id;
                    st.push(q);
                }
        }
        const sc = n * (1 - Math.hypot(cx / n / w - 0.5, cy / n / h - 0.5));
        if (sc > bestScore) {
            bestScore = sc;
            best = id;
            bestN = n;
        }
        id++;
    }
    if (bestN < 0.01 * w * h)
        return null;
    let mask = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++)
        mask[p] = lab[p] === best ? 1 : 0;
    // grown into the neighbours of the same hue as the patch (faces in shade, grooves, a logo): not
    // into a printed table of other colours
    // the patch's main hues: those of at least a tenth of it (a bit of printed cloth taken in is not one)
    const bins = new Array(36).fill(0);
    let nb = 0;
    for (let p = 0; p < w * h; p++)
        if (mask[p]) {
            bins[Math.floor(hue(col(p)) / 10) % 36]++;
            nb++;
        }
    const main = bins.map((v, i) => (v >= 0.1 * nb ? i * 10 + 5 : -1)).filter((v) => v >= 0);
    const hueOk = (c) => main.some((m) => { const d = Math.abs(hue(c) - m); return Math.min(d, 360 - d) < 15; });
    // blocks of a strong colour of another hue go (a printed motif bridged in)
    for (let p = 0; p < w * h; p++)
        if (mask[p] && sat(col(p)) >= 0.3 && !hueOk(col(p)))
            mask[p] = 0;
    const grow = [];
    for (let p = 0; p < w * h; p++)
        if (mask[p])
            grow.push(p);
    const fits = (p, q) => dev[q] < 0.25 && sat(col(q)) >= 0.3 && (near(p, q) < 0.1 || hueGap(col(p), col(q)) < 8) && hueOk(col(q));
    while (grow.length) {
        const p = grow.pop(), x = p % w, y = (p - x) / w;
        // a step to a neighbour, or a jump over a thin line (a bevel's light, a groove) of up to 2 blocks
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
            for (let k = 1; k <= 3; k++) {
                const xx = x + dx * k, yy = y + dy * k;
                if (xx < 0 || yy < 0 || xx >= w || yy >= h)
                    break;
                const q = yy * w + xx;
                if (mask[q])
                    break;
                if (fits(p, q) && (k === 1 || plain[q])) {
                    for (let j = 1; j <= k; j++) {
                        const r = (y + dy * j) * w + x + dx * j;
                        if (!mask[r]) {
                            mask[r] = 1;
                            grow.push(r);
                        }
                    }
                    break;
                }
            }
    }
    mask = morph(morph(mask, 3, true), 3, false);
    // holes filled: what the outside cannot reach
    const out = new Uint8Array(w * h), st = [];
    const seed = (p) => { if (!mask[p] && !out[p]) {
        out[p] = 1;
        st.push(p);
    } };
    for (let x = 0; x < w; x++) {
        seed(x);
        seed((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
        seed(y * w);
        seed(y * w + w - 1);
    }
    while (st.length) {
        const p = st.pop(), x = p % w, y = (p - x) / w;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1])
            if (q >= 0)
                seed(q);
    }
    let n = 0;
    for (let p = 0; p < w * h; p++) {
        if (!out[p])
            mask[p] = 1;
        n += mask[p];
    }
    if (n > 0.97 * w * h)
        return null;
    return { mask, w, h, step };
}
/** Whether the point (x, y) of the photo is in the mask. */
export const inMask = (m, x, y) => { const i = Math.floor(x / m.step), j = Math.floor(y / m.step); return i >= 0 && j >= 0 && i < m.w && j < m.h && m.mask[j * m.w + i] === 1; };
/** Convex hull (monotone chain) of points [x, y]. */
function hull(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) {
        while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0)
            lo.pop();
        lo.push(q);
    }
    for (const q of p.reverse()) {
        while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0)
            up.pop();
        up.push(q);
    }
    return lo.slice(0, -1).concat(up.slice(0, -1));
}
/** The polygon cut down to n corners, dropping each time the corner whose loss takes the least area. */
function fewer(P, n) {
    const p = P.slice();
    while (p.length > n) {
        let bi = 0, bs = Infinity;
        for (let i = 0; i < p.length; i++) {
            const s = area([p[(i + p.length - 1) % p.length], p[i], p[(i + 1) % p.length]]);
            if (s < bs) {
                bs = s;
                bi = i;
            }
        }
        p.splice(bi, 1);
    }
    return p;
}
const area = (q) => Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0)) / 2;
/**
 * The 4 corners of the figure in a photo, found by themselves (to be checked by hand):
 * "top" (from above): the largest quadrilateral in the outline of the pieces, or for a figure that
 * does not fill its rectangle (full = false) the largest triangle completed to a parallelogram;
 * clockwise on the picture from the top left. "angle" (3/4): the base seen from one of its corners:
 * the lowest point of the outline (the front corner), the lowest points of its left and right sides,
 * and the back corner hidden behind, as a parallelogram; in the order back, right, front, left.
 * Returns corners in the photo's pixels, or null.
 */
export function findCorners(img, kind = "top", full = true, box = null, all = false) {
    const m = pieceMask(img);
    if (!m)
        return null;
    const { mask, w, step } = m;
    const edge = [];
    for (let p = 0; p < mask.length; p++) {
        if (!mask[p])
            continue;
        const x = p % w, y = (p - x) / w;
        if (!mask[p - 1] || !mask[p + 1] || !mask[p - w] || !mask[p + w] || x === 0 || x === w - 1)
            edge.push([x + 0.5, y + 0.5]);
    }
    let H = hull(edge);
    if (H.length < 3)
        return null;
    const px = (q) => q.map(([x, y]) => [x * step, y * step]);
    if (kind === "angle") {
        // the outline of a box seen from above at an angle is a hexagon: its lowest corner is the front
        // corner of the base, the two next to it the left and right ones
        const P = fewer(H, 6);
        const fi = P.reduce((bi, q, i) => (q[1] > P[bi][1] ? i : bi), 0);
        const a = P[(fi + 1) % P.length], b = P[(fi + P.length - 1) % P.length], front = P[fi];
        const [left, right] = a[0] < b[0] ? [a, b] : [b, a];
        let back = [left[0] + right[0] - front[0], left[1] + right[1] - front[1]];
        // the back corner is hidden: with the figure's size, the camera is fitted to the 6 corners of the
        // outline (3 on the table, 3 on top) and the back corner comes from it; if the outline is not a
        // box's (a pyramid's top is smaller) the fit is poor and the parallelogram is kept
        if (box && P.length === 6) {
            const at = (q) => P.indexOf(q), n6 = (i) => P[(i + 6) % 6];
            const li = at(left), ri = at(right);
            const tl = n6(li + (n6(li + 1) === front ? -1 : 1)), tr = n6(ri + (n6(ri + 1) === front ? -1 : 1));
            const tb = P.find((q) => ![front, left, right, tl, tr].includes(q));
            const [BW, BD, BH] = box;
            const S = (q) => [q[0] * step, q[1] * step];
            const fit = fitPoints([[0, 0, BD], [BW, 0, BD], [BW, 0, 0], [0, BH, BD], [BW, BH, 0], [0, BH, 0]], [left, front, right, tl, tr, tb].map(S), img.width / 2, img.height / 2);
            const b = fit && fit.project([0, 0, 0]);
            if (b && all) {
                // both guesses, to be tried: the parallelogram and the box's
                const par = px([back, right, front, left]), bx = px([[b[0] / step, b[1] / step], right, front, left]);
                return area([back, right, front, left]) < 0.02 * mask.length ? null : [bx, par];
            }
            if (b && fit.rms < 0.04)
                back = [b[0] / step, b[1] / step];
        }
        if (area([back, right, front, left]) < 0.02 * mask.length)
            return null;
        return all ? [px([back, right, front, left])] : px([back, right, front, left]);
    }
    // fewer points for the search: the hull thinned to about 40
    if (H.length > 40) {
        const k = H.length / 40;
        H = Array.from({ length: 40 }, (_, i) => H[Math.floor(i * k)]);
    }
    const n = H.length;
    let best = null;
    if (full) {
        for (let a = 0; a < n; a++)
            for (let b = a + 1; b < n; b++)
                for (let c = b + 1; c < n; c++)
                    for (let d = c + 1; d < n; d++) {
                        const q = [H[a], H[b], H[c], H[d]], s = area(q);
                        if (!best || s > best.s)
                            best = { q, s };
                    }
    }
    else {
        for (let a = 0; a < n; a++)
            for (let b = a + 1; b < n; b++)
                for (let c = b + 1; c < n; c++) {
                    const t = [H[a], H[b], H[c]], s = area(t);
                    if (!best || s > best.s)
                        best = { t, s };
                }
        // the corner nearest a right angle is the one across from the missing corner
        const t = best.t;
        const cosAt = (i) => { const o = t[i], u = t[(i + 1) % 3], v = t[(i + 2) % 3]; const a1 = [u[0] - o[0], u[1] - o[1]], a2 = [v[0] - o[0], v[1] - o[1]]; return Math.abs(a1[0] * a2[0] + a1[1] * a2[1]) / (Math.hypot(...a1) * Math.hypot(...a2)); };
        const r = [0, 1, 2].reduce((a, b) => (cosAt(b) < cosAt(a) ? b : a));
        const o = t[r], u = t[(r + 1) % 3], v = t[(r + 2) % 3];
        best = { q: [o, u, [u[0] + v[0] - o[0], u[1] + v[1] - o[1]], v] };
    }
    if (!best?.q || area(best.q) < 0.02 * mask.length)
        return null;
    // clockwise on the picture (y down), from the top left
    let q = best.q;
    const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4;
    q = q.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
    const i0 = q.reduce((bi, p, i) => (p[0] + p[1] < q[bi][0] + q[bi][1] ? i : bi), 0);
    return px([0, 1, 2, 3].map((i) => q[(i0 + i) % 4]));
}
/** Cells of a coarse grid (w x h, cells of step pixels) inside a convex polygon (in pixels) set to 1. */
function fillConvex(g, w, h, step, poly) {
    const P = poly.map(([x, y]) => [x / step - 0.5, y / step - 0.5]);
    const ys = P.map((p) => p[1]);
    const y0 = Math.max(0, Math.ceil(Math.min(...ys))), y1 = Math.min(h - 1, Math.floor(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < P.length; i++) {
            const a = P[i], b = P[(i + 1) % P.length];
            if ((a[1] <= y && b[1] >= y) || (b[1] <= y && a[1] >= y)) {
                const x = a[1] === b[1] ? Math.min(a[0], b[0]) : a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
                const x2 = a[1] === b[1] ? Math.max(a[0], b[0]) : x;
                lo = Math.min(lo, x);
                hi = Math.max(hi, x2);
            }
        }
        for (let x = Math.max(0, Math.ceil(lo)); x <= Math.min(w - 1, Math.floor(hi)); x++)
            g[y * w + x] = 1;
    }
}
/** How well polygons (the figure drawn on the photo) cover the pieces' patch: intersection over union. */
export function overlap(m, polys) {
    const g = new Uint8Array(m.w * m.h);
    for (const p of polys)
        fillConvex(g, m.w, m.h, m.step, p);
    let i = 0, u = 0;
    for (let k = 0; k < g.length; k++) {
        const a = g[k], b = m.mask[k];
        if (a && b)
            i++;
        if (a || b)
            u++;
    }
    return u ? i / u : 0;
}
/** The outline of a cube's 8 corners as seen: their convex hull. */
export const outline = (pts) => hull(pts);
/**
 * Corners moved until the figure they draw covers the pieces' patch best: polysOf(x) gives the
 * figure's polygons for the parameters x (null when they make no sense). Returns { x, score }.
 */
export function refineFit(m, polysOf, x0, steps, iters = 300) {
    const score = (x) => { const p = polysOf(x); return p ? -overlap(m, p) : 1; };
    const r = simplex(score, x0, steps, iters);
    return { x: r.x, score: -r.cost };
}
/** A camera moved from a pose by small changes x: [rotation (3), shift (3), log of the focal scale]. */
export function poseCamera(pose, x, width, height) {
    const R = rotation(x.slice(0, 3)), rot = (v) => [0, 1, 2].map((i) => R[i][0] * v[0] + R[i][1] * v[1] + R[i][2] * v[2]);
    const A = rot(pose.A), B = rot(pose.B), U = rot(pose.U), s = Math.hypot(...pose.T);
    const T = pose.T.map((t, i) => t + x[3 + i] * s), f = pose.f * Math.exp(x[6]), cx = width / 2, cy = height / 2;
    return ([X, Y, Z]) => {
        const p = [0, 1, 2].map((i) => X * A[i] + Z * B[i] + Y * U[i] + T[i]);
        return p[2] > 1e-6 ? [cx + (f * p[0]) / p[2], cy + (f * p[1]) / p[2]] : null;
    };
}
/** How much the colour varies inside a cell (the wood's grain; a plain box bottom has little). */
function cellGrain(img, H, col, row, cols, rows) {
    const cs = [];
    for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++) {
            const [x, y] = project(H, [(col + 0.25 + i * 0.125) / cols, (row + 0.25 + j * 0.125) / rows]);
            const c = pixel(img, x, y);
            if (c)
                cs.push(c);
        }
    if (cs.length < 3)
        return 0;
    const m = [0, 1, 2].map((k) => cs.reduce((t, c) => t + c[k], 0) / cs.length);
    return Math.sqrt(cs.reduce((t, c) => t + d2(c, m), 0) / cs.length);
}
const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
/**
 * Which cells of a figure seen from above hold a piece. Usually by colour (splitColours): the pieces'
 * wood against the paler box. But in a box of the pieces' own red the empty bottom is red too: then
 * the edges tell. Between two pieces, or a piece and the bottom, there is always an edge (a groove,
 * a bevel, a step); inside the empty bottom there is none. The cells are joined into patches across
 * the borders with no edge, and a patch clearly darker than the patches around it (by a fifth or so: lower down, in
 * their shade) is the bottom. inFig(a, b) says which cells of the qw x qh grid are the figure's.
 * Returns { cells: [[a, b]...], on: [bool...] }.
 */
export function detectCells(img, H, qw, qh, inFig) {
    const cells = [], cols = [];
    for (let a = 0; a < qw; a++)
        for (let b = 0; b < qh; b++)
            if (inFig(a, b)) {
                cells.push([a, b]);
                cols.push(sampleCell(img, H, a, b, qw, qh));
            }
    const on = splitColours(cols);
    if (cells.length < 2)
        return { cells, on };
    // two strong colours of different hue (coloured wood in a coloured box): the box's bottom is plain,
    // the wood has its grain
    const { g, m } = twoMeans(cols);
    if (sat(m[0]) > 0.4 && sat(m[1]) > 0.4 && hueGap(m[0], m[1]) > 15 && g.some(Boolean) && !g.every(Boolean)) {
        const devs = cells.map(([a, b]) => cellGrain(img, H, a, b, qw, qh));
        const md = (k) => { const v = devs.filter((_, i) => g[i] === k).sort((x, y) => x - y); return v[Math.floor(v.length * 0.3)]; }; // low: cells half on a wall are not plain
        const d0 = md(false), d1 = md(true);
        if (Math.min(d0, d1) < 0.65 * Math.max(d0, d1)) {
            const boxIs = d1 < d0; // the plainer group is the box
            return { cells, on: g.map((x) => x !== boxIs) };
        }
    }
    // all one strong colour? (hue near the cells' own, every cell saturated)
    const ref = cols.reduce((s, c) => s.map((v, i) => v + c[i] / cols.length), [0, 0, 0]);
    const oneRed = cols.filter((c) => sat(c) > 0.4 && hueGap(c, ref) < 25).length >= 0.9 * cols.length;
    if (!oneRed)
        return { cells, on };
    const L = (u, v) => { const [x, y] = project(H, [u / qw, v / qh]); const c = pixel(img, x, y); return c ? lum(c) : null; };
    // the brightness across a line, near it: its spread (an edge, a groove or a bevel makes one)
    const across = (u, v, du, dv) => {
        const p = [];
        for (let k = -3; k <= 3; k++) {
            const l = L(u + (k * du) / 10, v + (k * dv) / 10);
            if (l != null)
                p.push(l);
        }
        return p.length < 3 ? 0 : Math.max(...p) - Math.min(...p);
    };
    const med = (xs) => { const s = xs.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
    // along a border, the middle of five spreads (one line crossing it by chance does not count)
    const border = (a, b, vertical) => med([0.2, 0.35, 0.5, 0.65, 0.8].map((t) => (vertical ? across(a + 1, b + t, 1, 0) : across(a + t, b + 1, 0, 1))));
    // the same through the middle of each cell: what a border with no edge looks like
    const noise = med(cells.flatMap(([a, b]) => [across(a + 0.5, b + 0.5, 1, 0), across(a + 0.5, b + 0.5, 0, 1)]));
    const edgeMin = Math.max(0.05, 2.5 * noise);
    const at = new Map(cells.map(([a, b], i) => [a + "," + b, i]));
    const parent = cells.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const links = [];
    let edges = 0, borders = 0;
    cells.forEach(([a, b], i) => {
        for (const [da, db, vertical] of [[1, 0, true], [0, 1, false]]) {
            const j = at.get(a + da + "," + (b + db));
            if (j == null)
                continue;
            borders++;
            if (border(a, b, vertical) >= edgeMin) {
                edges++;
                links.push([i, j]);
            }
            else
                parent[find(i)] = find(j);
        }
    });
    // hardly an edge anywhere: one even surface, the box with nothing in it
    if (edges < 0.08 * borders)
        return { cells, on: cells.map(() => false) };
    // each patch's brightness, against the patches it borders
    const sum = new Map(), cnt = new Map();
    cells.forEach((_, i) => { const r = find(i); sum.set(r, (sum.get(r) || 0) + lum(cols[i])); cnt.set(r, (cnt.get(r) || 0) + 1); });
    const pl = (r) => sum.get(r) / cnt.get(r);
    const near = new Map();
    for (const [i, j] of links) {
        const ri = find(i), rj = find(j);
        if (ri === rj)
            continue;
        if (!near.has(ri))
            near.set(ri, new Set());
        if (!near.has(rj))
            near.set(rj, new Set());
        near.get(ri).add(rj);
        near.get(rj).add(ri);
    }
    const bottom = new Set();
    for (const r of sum.keys()) {
        const ns = [...(near.get(r) || [])];
        if (!ns.length)
            continue;
        const around = ns.reduce((s, n) => s + pl(n) * cnt.get(n), 0) / ns.reduce((s, n) => s + cnt.get(n), 0);
        if (pl(r) < 0.82 * around)
            bottom.add(r);
    }
    return { cells, on: cells.map((_, i) => !bottom.has(find(i))) };
}
/*
 * The camera of a photo at an angle found from the photo itself. A figure built only in part has no
 * box outline to match, so two things are used together: the pieces' patch, covered by the cubes the
 * camera would keep (with the cubes on the table all there and none hanging in the air), and the
 * edges of the pieces, which all run along the three directions of the figure (two across the table
 * and up): the camera that sends them toward their vanishing points is the right tilt and lens.
 */
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (v) => { const l = Math.hypot(...v) || 1; return v.map((t) => t / l); };
/**
 * A camera around the figure (size [W, H, D] in cubes, Y up): x = [turn around, height angle, log of
 * the distance, roll, where the figure's centre is in the picture (2, pixels from the middle), log of
 * the focal length]. The optical centre is the middle of the picture, as cameraFromBase takes it.
 */
export function orbitCamera(x, width, height, size) {
    const [az, el, ld, roll, u, v, lf] = x;
    const f = 0.8 * Math.max(width, height) * Math.exp(lf), d = Math.hypot(...size) * Math.exp(ld);
    const C = size.map((t) => t / 2), cx = width / 2, cy = height / 2;
    const eye = [C[0] + d * Math.cos(el) * Math.sin(az), C[1] + d * Math.sin(el), C[2] + d * Math.cos(el) * Math.cos(az)];
    const fw = unit3(C.map((t, i) => t - eye[i]));
    let rt = unit3(cross3(fw, [0, 1, 0])), up = cross3(rt, fw);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    [rt, up] = [rt.map((t, i) => cr * t + sr * up[i]), up.map((t, i) => -sr * rt[i] + cr * t)];
    const dn = up.map((t) => -t);
    // turned so that the centre lands at (u, v)
    const w = unit3([u / f, v / f, 1]), ax = cross3([0, 0, 1], w), s = Math.hypot(...ax), co = w[2];
    let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    if (s > 1e-9) {
        const k = ax.map((t) => t / s), V = 1 - co;
        R = [[co + k[0] * k[0] * V, k[0] * k[1] * V - k[2] * s, k[0] * k[2] * V + k[1] * s],
            [k[1] * k[0] * V + k[2] * s, co + k[1] * k[1] * V, k[1] * k[2] * V - k[0] * s],
            [k[2] * k[0] * V - k[1] * s, k[2] * k[1] * V + k[0] * s, co + k[2] * k[2] * V]];
    }
    const toCam = (q) => { const p = [dot3(q, rt), dot3(q, dn), dot3(q, fw)]; return R.map((row) => dot3(row, p)); };
    return {
        f, eye,
        /** Where lines along the direction D meet in the picture: [x, y, w] (w 0: they stay parallel). */
        vp: (D) => toCam(D),
        project: (X) => {
            const p = toCam(X.map((t, i) => t - eye[i]));
            return p[2] > 1e-6 ? [cx + (f * p[0]) / p[2], cy + (f * p[1]) / p[2]] : null;
        },
    };
}
/** Strong brightness edges on the pieces' patch and just around it: [x, y, dx, dy] (along the edge). */
export function edgels(img, m, share = 0.08) {
    const s = 2, W = Math.floor(img.width / s), H = Math.floor(img.height / s), G = new Float32Array(W * H), d = img.data;
    for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
            let t = 0;
            for (let b = 0; b < s; b++)
                for (let a = 0; a < s; a++) {
                    const o = ((j * s + b) * img.width + i * s + a) * 4;
                    t += 0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2];
                }
            G[j * W + i] = t / (s * s);
        }
    const r = 1.2 * m.step, out = [];
    for (let j = 1; j < H - 1; j++)
        for (let i = 1; i < W - 1; i++) {
            const X = (i + 0.5) * s, Y = (j + 0.5) * s;
            if (!inMask(m, X, Y) && !inMask(m, X - r, Y) && !inMask(m, X + r, Y) && !inMask(m, X, Y - r) && !inMask(m, X, Y + r))
                continue;
            const g = (a, b) => G[(j + b) * W + i + a];
            const gx = g(1, -1) + 2 * g(1, 0) + g(1, 1) - g(-1, -1) - 2 * g(-1, 0) - g(-1, 1);
            const gy = g(-1, 1) + 2 * g(0, 1) + g(1, 1) - g(-1, -1) - 2 * g(0, -1) - g(1, -1);
            const mag = Math.hypot(gx, gy);
            if (mag > 1)
                out.push([X, Y, -gy / mag, gx / mag, mag]);
        }
    out.sort((a, b) => b[4] - a[4]);
    const top = out.slice(0, Math.floor(out.length * share));
    // no more than enough: every k-th of the strongest
    const k = Math.ceil(top.length / 1500);
    return k > 1 ? top.filter((_, i) => i % k === 0) : top;
}
/** How many of the edges run toward one of the figure's three vanishing points (0..1). */
export function edgeFit(cam, es, width, height) {
    const vps = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(cam.vp), cx = width / 2, cy = height / 2;
    // within about 3 degrees: the sine of the angle between the edge and the way to the point, squared
    const s2 = (3 * Math.PI / 180) ** 2 * 2;
    const pts = vps.map((v) => (Math.abs(v[2]) < 1e-9 ? { inf: true, x: v[0], y: v[1] } : { inf: false, x: cx + (cam.f * v[0]) / v[2], y: cy + (cam.f * v[1]) / v[2] }));
    let tot = 0;
    for (const [X, Y, dx, dy] of es) {
        let best = Infinity;
        for (const q of pts) {
            const tx = q.inf ? q.x : q.x - X, ty = q.inf ? q.y : q.y - Y, l2 = tx * tx + ty * ty;
            if (l2 < 1e-12)
                continue;
            const cr = tx * dy - ty * dx, sin2 = (cr * cr) / l2;
            if (sin2 < best)
                best = sin2;
        }
        if (best < 9 * s2)
            tot += Math.exp(-best / s2);
    }
    return es.length ? tot / es.length : 0;
}
/** The rows of a convex polygon on the mask's grid: calls cell(k) for each cell inside. */
function eachCell(m, poly, cell) {
    const P = poly.map(([x, y]) => [x / m.step - 0.5, y / m.step - 0.5]);
    const ys = P.map((p) => p[1]);
    const y0 = Math.max(0, Math.ceil(Math.min(...ys))), y1 = Math.min(m.h - 1, Math.floor(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < P.length; i++) {
            const a = P[i], b = P[(i + 1) % P.length];
            if ((a[1] <= y && b[1] >= y) || (b[1] <= y && a[1] >= y)) {
                const x = a[1] === b[1] ? Math.min(a[0], b[0]) : a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
                const x2 = a[1] === b[1] ? Math.max(a[0], b[0]) : x;
                lo = Math.min(lo, x);
                hi = Math.max(hi, x2);
            }
        }
        for (let x = Math.max(0, Math.ceil(lo)); x <= Math.min(m.w - 1, Math.floor(hi)); x++)
            cell(y * m.w + x);
    }
}
/**
 * The cubes a camera keeps (almost all their outline on the pieces' patch) and how well they cover
 * it, less for each cube missing on the table and each kept one with an empty place under it.
 * polys: the outline of each cube; at: each cube's [x, y, z] in the figure (y 0 on the table).
 */
export function keptFit(m, polys, at, share = 0.8, pb = 0.02, pf = 0.01) {
    const g = new Uint8Array(m.w * m.h), kept = polys.map(() => false);
    polys.forEach((p, ci) => {
        let n = 0, on = 0;
        eachCell(m, p, (k) => { n++; on += m.mask[k]; });
        if (n && on >= share * n) {
            kept[ci] = true;
            eachCell(m, p, (k) => { g[k] = 1; });
        }
    });
    let i = 0, u = 0;
    for (let k = 0; k < g.length; k++) {
        const a = g[k], b = m.mask[k];
        if (a && b)
            i++;
        if (a || b)
            u++;
    }
    const where = new Map(at.map((c, ci) => [c.join(), ci]));
    let bottom = 0, hanging = 0;
    at.forEach((c, ci) => {
        if (c[1] === 0) {
            if (!kept[ci])
                bottom++;
            return;
        }
        const below = where.get([c[0], c[1] - 1, c[2]].join());
        if (kept[ci] && below !== undefined && !kept[below])
            hanging++;
    });
    return { score: (u ? i / u : 0) - pb * bottom - pf * hanging, kept };
}
export function fitOrbit(img, m, at, size, opts = {}) {
    const W = img.width, H = img.height, es = edgels(img, m);
    const corners = at.map((c) => [0, 1].flatMap((dx) => [0, 1].flatMap((dy) => [0, 1].map((dz) => [c[0] + dx, c[1] + dy, c[2] + dz]))));
    const score = (x) => {
        if (x[1] < 0.1 || x[1] > 1.45 || Math.abs(x[3]) > 0.6)
            return null; // from above, the phone upright
        const cam = orbitCamera(x, W, H, size), polys = [];
        for (const cs of corners) {
            const q = cs.map(cam.project);
            if (q.some((p) => !p))
                return null;
            polys.push(hull(q));
        }
        return keptFit(m, polys, at, opts.share, opts.pb, opts.pf).score + ew * edgeFit(cam, es, W, H) - 0.02 * Math.abs(x[6]);
    };
    const ew = opts.edges ?? 2;
    // where the patch is and how big
    let sx = 0, sy = 0, n = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let j = 0; j < m.h; j++)
        for (let i = 0; i < m.w; i++)
            if (m.mask[j * m.w + i]) {
                const X = (i + 0.5) * m.step, Y = (j + 0.5) * m.step;
                sx += X;
                sy += Y;
                n++;
                x0 = Math.min(x0, X);
                x1 = Math.max(x1, X);
                y0 = Math.min(y0, Y);
                y1 = Math.max(y1, Y);
            }
    if (!n)
        return null;
    const F0 = 0.8 * Math.max(W, H), ld0 = Math.log((F0 * 0.85) / Math.max(x1 - x0, y1 - y0));
    const starts = [];
    for (let a = 0; a < 360; a += 15)
        for (const e of [20, 35, 50, 65, 80]) {
            const x = [(a * Math.PI) / 180, (e * Math.PI) / 180, ld0, 0, sx / n - W / 2, sy / n - H / 2, 0];
            const s = score(x);
            if (s !== null)
                starts.push({ x, s });
        }
    starts.sort((a, b) => b.s - a.s);
    const cost = (x) => { const s = score(x); return s === null ? 9 : -s; };
    let best = null;
    for (const st of starts.slice(0, opts.tries || 6)) {
        let r = simplex(cost, st.x, [0.15, 0.15, 0.1, 0.05, 20, 20, 0.15], 300);
        r = simplex(cost, r.x, [0.05, 0.05, 0.04, 0.02, 6, 6, 0.06], 250);
        if (!best || r.cost < best.cost)
            best = r;
    }
    if (!best || best.cost >= 9)
        return null;
    return { x: best.x, camera: orbitCamera(best.x, W, H, size), score: -best.cost };
}
