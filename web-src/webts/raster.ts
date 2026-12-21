// Small pure helpers of the canvas renderer (no DOM, no three.js), tested in tests/raster.test.mjs.

/**
 * Cuts a polygon in clip space (x, y, z, w per corner, flat) at the near plane (z >= -w, OpenGL style),
 * so no corner is behind the camera. Writes the corners left into `out` and returns it (empty when
 * the whole polygon is behind).
 */
export function clipNear(src: ArrayLike<number>, n: number, out: number[], stride = 4): number[] {
  out.length = 0;
  for (let i = 0; i < n; i++) {
    const a = i * stride, b = ((i + 1) % n) * stride;
    const da = src[a + 2] + src[a + 3], db = src[b + 2] + src[b + 3];
    if (da >= 0) for (let k = 0; k < stride; k++) out.push(src[a + k]);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      for (let k = 0; k < stride; k++) out.push(src[a + k] + (src[b + k] - src[a + k]) * t);
    }
  }
  return out;
}

/**
 * Pairs of triangles that make one quad (two triangles in a row that share an edge and lie in the same
 * plane): drawn as one polygon, so no seam shows along the diagonal. `tri(i)` gives the 3 vertex ids of
 * triangle i, `normal(i)` its unit normal. Returns polygons as lists of vertex ids, in the triangles' turn.
 */
export function mergeTriangles(count: number, tri: (i: number) => [number, number, number], normal: (i: number) => [number, number, number]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < count; i++) {
    const a = tri(i);
    if (i + 1 < count) {
      const b = tri(i + 1);
      const shared = a.filter((v) => b.includes(v));
      const extra = b.filter((v) => !a.includes(v));
      if (shared.length === 2 && extra.length === 1) {
        const na = normal(i), nb = normal(i + 1);
        if (na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2] > 0.9999) {
          // the new corner goes between the two shared ones, where they follow each other in a's turn
          for (let k = 0; k < 3; k++) {
            const p = a[k], q = a[(k + 1) % 3];
            if (shared.includes(p) && shared.includes(q)) {
              out.push([...a.slice(0, k + 1), extra[0], ...a.slice(k + 1)]);
              break;
            }
          }
          i++;
          continue;
        }
      }
    }
    out.push(a.slice());
  }
  return out;
}

/** Linear 0..1 to sRGB 0..1 (what three.js does when the output colour space is sRGB). */
export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function smoothstep(lo: number, hi: number, x: number): number {
  if (lo === hi) return x < lo ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

/** How a point or spot light fades with the distance (three.js getDistanceAttenuation). */
export function distanceAttenuation(d: number, cutoff: number, decay: number): number {
  let f = 1 / Math.max(Math.pow(d, decay), 0.01);
  if (cutoff > 0) {
    const k = Math.min(1, Math.max(0, 1 - Math.pow(d / cutoff, 4)));
    f *= k * k;
  }
  return f;
}

/** "rgb(r,g,b)" from three 0..1 values, clamped. */
export function cssColor(r: number, g: number, b: number): string {
  const q = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  return `rgb(${q(r)},${q(g)},${q(b)})`;
}

/**
 * The affine map that takes the texture triangle (u, v in pixels) to the screen triangle: [a, b, c, d, e, f]
 * for setTransform, or null when the texture triangle is flat.
 */
export function affineFromTriangles(s: number[], t: number[]): [number, number, number, number, number, number] | null {
  const [x0, y0, x1, y1, x2, y2] = s, [u0, v0, u1, v1, u2, v2] = t;
  const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
  if (Math.abs(det) < 1e-9) return null;
  const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / det;
  const c = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / det;
  const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / det;
  const d = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / det;
  return [a, b, c, d, x0 - a * u0 - c * v0, y0 - b * u0 - d * v0];
}
