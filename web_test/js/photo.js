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
  return sat(m[1]) >= sat(m[0]) ? g : g.map((x) => !x);
}
