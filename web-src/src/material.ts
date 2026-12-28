// Look of the real Kuedro set: stained beech, satin varnish, rounded edges, a thin groove between pieces.
// Geometry, procedural wood textures and the material (MeshStandardMaterial with rounded-edge shading).
import * as THREE from "../vendor/three.module.min.js";
import type { Cell, RGB } from "./game.js";

/** A point or direction in 3D: [x, y, z]. */
type V3 = number[];

// ------------------------------------------------------------------ geometry
const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * One geometry per piece with only its outer faces (like the merged Unity cubes).
 * size: cell size; gap: how far each face is pulled in, so two pieces side by side leave a groove of 2 x gap.
 * Extra attributes for the material: edge (position in the face, -1..1), emask / cmask (convex / concave
 * edges of the face: -u, +u, -v, +v), fu / fv (face directions).
 */
export function pieceGeometry(cells: Cell[], pivot: Cell, size: number, gap = 0, seed = 0): THREE.BufferGeometry {
  const set = new Set(cells.map((c) => c.join()));
  const has = (c: V3) => set.has(c.join());
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], edge: number[] = [], emask: number[] = [], cmask: number[] = [], fu: number[] = [], fv: number[] = [], idx: number[] = [];
  const half = size / 2;
  const inner = Math.max(half - gap, half * 0.1);
  const ou = (seed * 0.37) % 1, ov = (seed * 0.61) % 1; // each piece gets its own part of the grain
  for (const c of cells) {
    const o = [(c[0] - pivot[0]) * size, (c[1] - pivot[1]) * size, (c[2] - pivot[2]) * size];
    for (const f of FACES) {
      if (has(add(c, f.n))) continue;
      // each side of the face: flat (the face goes on), convex (the piece turns away) or concave (a wall rises)
      // (two cubes touching only along an edge count as convex: the groove separates them there)
      const kind = (d: V3) => (!has(add(c, d)) ? 1 : has(add(add(c, d), f.n)) ? 2 : 0);
      const sides = [kind(f.u.map((x) => -x)), kind(f.u), kind(f.v.map((x) => -x)), kind(f.v)];
      const em = sides.map((k) => (k === 1 ? 1 : 0)), cm = sides.map((k) => (k === 2 ? 1 : 0));
      const vert = (x: number, y: number) => {
        for (let i = 0; i < 3; i++) pos.push(o[i] + f.n[i] * (half - gap) + f.u[i] * x + f.v[i] * y);
        nor.push(...f.n);
        // grain continues across the cells of a face
        uv.push((dot(o, f.u) / size + 0.5 + x / size) * 0.22 + ou, (dot(o, f.v) / size + 0.5 + y / size) * 0.22 + ov + dot(o, f.n) / size * 0.07);
        // measured from the face's own border (half - gap), so the rounding is the same with any groove
        edge.push(x / inner, y / inner);
        emask.push(...em);
        cmask.push(...cm);
        fu.push(...f.u);
        fv.push(...f.v);
        return pos.length / 3 - 1;
      };
      if (gap <= 0) {
        const q = [vert(-half, -half), vert(half, -half), vert(half, half), vert(-half, half)];
        idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        continue;
      }
      // With a groove the piece is the set of points whose box of radius gap fits inside its cubes (every
      // face pulled in by gap). On this face plane a point belongs to the surface when its gap-square is
      // covered by the cubes of this layer but not by the layer above. The plane is cut into 5 x 5 cells
      // at the cube borders +- gap: each is wholly in or out. A cell is drawn by the face whose column holds
      // it, or, over a covered column, by the smallest exposed neighbour within reach (so it is drawn once).
      const cell = (i: number, j: number, l = 0) => add(add(add(c, f.u, i), f.v, j), f.n, l);
      const col = (t: number) => Math.floor((t + half) / size);
      const covered = (l: number, x: number, y: number) => {
        for (let i = col(x - gap); i <= col(x + gap); i++)
          for (let j = col(y - gap); j <= col(y + gap); j++) if (!has(cell(i, j, l))) return false;
        return true;
      };
      const exposed = (i: number, j: number) => has(cell(i, j)) && !has(cell(i, j, 1));
      const ownedHere = (x: number, y: number) => {
        const i = col(x), j = col(y);
        if (exposed(i, j)) return i === 0 && j === 0;
        let best: [string, number, number] | null = null;
        for (let a = i - 1; a <= i + 1; a++)
          for (let b = j - 1; b <= j + 1; b++) {
            if (!exposed(a, b)) continue;
            const dx = Math.max(0, Math.abs(x - a * size) - half), dy = Math.max(0, Math.abs(y - b * size) - half);
            if (dx >= gap || dy >= gap) continue;
            const key = cell(a, b).join();
            if (best === null || key < best[0]) best = [key, a, b];
          }
        return best !== null && best[1] === 0 && best[2] === 0;
      };
      const cuts = [-half - gap, -half, -half + gap, half - gap, half, half + gap];
      for (let jy = 0; jy < 5; jy++) {
        const y0 = cuts[jy], y1 = cuts[jy + 1], cy = (y0 + y1) / 2;
        let run = -1;
        for (let ix = 0; ix <= 5; ix++) {
          const cx = ix < 5 ? (cuts[ix] + cuts[ix + 1]) / 2 : 0;
          const on = ix < 5 && covered(0, cx, cy) && !covered(1, cx, cy) && ownedHere(cx, cy);
          if (on && run < 0) run = ix;
          if (!on && run >= 0) {
            // one quad per run of cells in this row
            const x0 = cuts[run], x1 = cuts[ix];
            const q = [vert(x0, y0), vert(x1, y0), vert(x1, y1), vert(x0, y1)];
            idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
            run = -1;
          }
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 2));
  g.setAttribute("emask", new THREE.Float32BufferAttribute(emask, 4));
  g.setAttribute("cmask", new THREE.Float32BufferAttribute(cmask, 4));
  g.setAttribute("fu", new THREE.Float32BufferAttribute(fu, 3));
  g.setAttribute("fv", new THREE.Float32BufferAttribute(fv, 3));
  g.setIndex(idx);
  g.computeTangents();
  g.computeBoundingSphere();
  return g;
}

// ------------------------------------------------------------------ procedural beech texture
/** Tileable value noise on a lattice of `period` cells. */
function makeNoise(period: number, seed: number): (x: number, y: number) => number {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lat = new Float32Array(period * period).map(rnd);
  const fade = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = fade(x - xi), fy = fade(y - yi);
    const at = (i: number, j: number) => lat[(((j % period) + period) % period) * period + (((i % period) + period) % period)];
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/**
 * Beech grain made in a canvas: a light albedo (multiplied by the stain colour) and a matching normal map.
 * Grain runs along u. Returns {map, normalMap}.
 */
export function beechTextures(N = 512): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const n1 = makeNoise(4, 7), n2 = makeNoise(16, 11), n3 = makeNoise(64, 3), n4 = makeNoise(8, 5);
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      // growth rings: bands across v, wavy along u
      // beech is straight-grained: gentle waves only
      const warp = n1(u * 4, v * 4) * 0.9 + n2(u * 16, v * 16) * 0.12;
      const ring = (v * 7 + warp) % 1;
      const band = Math.pow(Math.sin(Math.PI * ring), 8);
      // fibres: long thin streaks along u
      const fibre = n3(u * 4, v * 64) * 0.7 + n2(u * 2, v * 16) * 0.3;
      // beech "flecks": small darker rays
      const fleck = Math.max(0, n4(u * 8, v * 8) * n3(u * 16, v * 64) - 0.42) * 3;
      h[y * N + x] = 0.55 * band + 0.35 * fibre + 0.25 * fleck;
    }
  const albedo = document.createElement("canvas");
  const normal = document.createElement("canvas");
  albedo.width = albedo.height = normal.width = normal.height = N;
  const ca = albedo.getContext("2d")!, cn = normal.getContext("2d")!;
  const ia = ca.createImageData(N, N), inm = cn.createImageData(N, N);
  const H = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, k = h[y * N + x];
      const a = 1 - 0.16 * k; // light wood: the stain colour shows almost unchanged
      ia.data[i] = 255 * a; ia.data[i + 1] = 255 * (a - 0.01); ia.data[i + 2] = 255 * (a - 0.02); ia.data[i + 3] = 255;
      const dx = (H(x + 1, y) - H(x - 1, y)) * 1.2, dy = (H(x, y + 1) - H(x, y - 1)) * 1.2;
      const l = Math.hypot(dx, dy, 1);
      inm.data[i] = 255 * (0.5 - 0.5 * dx / l); inm.data[i + 1] = 255 * (0.5 + 0.5 * dy / l); inm.data[i + 2] = 255 * (0.5 + 0.5 / l); inm.data[i + 3] = 255;
    }
  ca.putImageData(ia, 0, 0);
  cn.putImageData(inm, 0, 0);
  const tex = (cv: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  return { map: tex(albedo), normalMap: tex(normal) };
}

// ------------------------------------------------------------------ material
/**
 * MeshStandardMaterial that rounds the convex edges in the shading (the normal bends toward the edge)
 * and darkens the inside corners a little.
 * bevel: width of the rounding, as a fraction of half a cell; cavity: darkening of inside corners (0..1);
 * round: the profile, false = classic (the normal turns up to ~80 degrees, a sharp light at the edge),
 * true = round (a quarter circle shared with the next face: 45 degrees at the edge, no seam). Both change
 * live through m.userData.bevel / m.userData.round.
 */
/** The options of woodMaterial. */
export interface WoodOptions {
  color: RGB;
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  normalScale?: number;
  roughness?: number;
  metalness?: number;
  emissive?: number;
  bevel?: number;
  cavity?: number;
  round?: boolean;
  clearcoat?: { amount: number; roughness: number } | null;
}

export function woodMaterial({ color, map, normalMap, normalScale = 1, roughness = 0.5, metalness = 0, emissive = 0, bevel = 0.2, cavity = 0.3, round = false, clearcoat = null }: WoodOptions): THREE.MeshStandardMaterial {
  const c = new THREE.Color(color[0], color[1], color[2]);
  const Mat = clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Mat({
    color: c,
    map, normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughness, metalness,
    emissive: c.clone(), emissiveIntensity: emissive,
    transparent: true, opacity: 1,
    // pushes the faces back a little so the selection outline draws cleanly on top
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    ...(clearcoat ? { clearcoat: clearcoat.amount, clearcoatRoughness: clearcoat.roughness } : {}),
  });
  m.userData.bevel = { value: bevel };
  m.userData.cavity = { value: cavity };
  m.userData.round = { value: round ? 1 : 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBevel = m.userData.bevel;
    sh.uniforms.uCavity = m.userData.cavity;
    sh.uniforms.uRound = m.userData.round;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
attribute vec2 edge; attribute vec4 emask; attribute vec4 cmask; attribute vec3 fu; attribute vec3 fv;
varying vec2 vEdge; varying vec4 vEmask; varying vec4 vCmask; varying vec3 vFu; varying vec3 vFv;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vEdge = edge; vEmask = emask; vCmask = cmask;
vFu = normalize(normalMatrix * fu); vFv = normalize(normalMatrix * fv);`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
uniform float uBevel; uniform float uCavity; uniform float uRound;
varying vec2 vEdge; varying vec4 vEmask; varying vec4 vCmask; varying vec3 vFu; varying vec3 vFv;
float kEdge(float x) { return smoothstep(1.0 - uBevel, 1.0, x); }
// how far the normal turns at x (0..1 across the face): classic or round (a circle's arc up to 45 degrees)
float kTurn(float x) {
  if (uRound < 0.5) return kEdge(x) * 1.4;
  return asin(0.7071 * clamp((x - (1.0 - uBevel)) / max(uBevel, 1e-4), 0.0, 1.0));
}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
{
  float aw = uBevel * 1.6;
  float cx = max(vCmask.x * smoothstep(1.0 - aw, 1.0, -vEdge.x), vCmask.y * smoothstep(1.0 - aw, 1.0, vEdge.x));
  float cy = max(vCmask.z * smoothstep(1.0 - aw, 1.0, -vEdge.y), vCmask.w * smoothstep(1.0 - aw, 1.0, vEdge.y));
  diffuseColor.rgb *= 1.0 - uCavity * max(cx, cy);
}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{
  // quarter-round profile: the normal turns up to ~80 degrees toward a convex edge
  float tx = vEmask.y * kTurn(vEdge.x) - vEmask.x * kTurn(-vEdge.x);
  float ty = vEmask.w * kTurn(vEdge.y) - vEmask.z * kTurn(-vEdge.y);
  vec3 bent = normal + vFu * tan(tx) + vFv * tan(ty);
  normal = normalize(bent);
}`);
  };
  // the shader depends on the attributes, not on the uniform values: one program for all pieces
  m.customProgramCacheKey = () => "kuedro-wood" + (clearcoat ? "-cc" : "");
  return m;
}

// ------------------------------------------------------------------ logo
// The Kuedro logo engraved in gold on the two large faces of the square piece (like the real set),
// in the game and in the viewers. One material and texture for every piece (userData.shared: not disposed).
/** The logo's picture: white, see-through where there is no ink. */
export const LOGO_IMAGE = new URL("../textures/kuedro_logo_engraved.png", import.meta.url).href; // also for a page outside the game's folder (/build)
let logoMat: THREE.MeshStandardMaterial | null = null;
const inks = new Set<THREE.MeshStandardMaterial>(); // the other prints with the logo's look (inkMaterial)
let logoSeen: () => void;
/** The logo's picture has arrived: a page that draws only when something changes draws again. */
export const logoLoaded = new Promise<void>((done) => { logoSeen = done; });
/** The gold of the real set, the logo's colour unless another is chosen. */
export const LOGO_GOLD = "#dba34d";
/** How the logo shines: bands of light that run over it while the piece or the view turns, like a foil print.
 *  A band is where the mirrored view direction r (in the world) has cos(dot(r, dir) * bands) near 1. */
export interface Shine { dir: [number, number, number]; bands: number; sharp: number; base: number; glint: number; white: number }
const LOGO_SHINE: Shine = {
  dir: [0.7, 0.3, 0.65], bands: 12, sharp: 3,
  base: 1, // the light it always gives back, in its own colour
  glint: 0.6, white: 0.15, // what a band adds: in its own colour, and in white
};
/** Adds the shine to a material; the canvas renderer (/webTS) reads it from userData.shine. */
function addShine(m: THREE.MeshStandardMaterial, s: Shine) {
  const f = (v: number) => v.toFixed(4);
  m.userData.shine = s;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `{
  vec3 mirrored = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
  float band = pow(0.5 + 0.5 * cos(dot(mirrored, vec3(${s.dir.map(f).join()})) * ${f(s.bands)}), ${f(s.sharp)});
  outgoingLight += irradiance * RECIPROCAL_PI * (diffuseColor.rgb * (${f(s.base)} + ${f(s.glint)} * band) + ${f(s.white)} * band);
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "kuedro-shine";
}
export function logoMaterial(): THREE.MeshStandardMaterial {
  if (logoMat) return logoMat;
  const tex = new THREE.TextureLoader().load(LOGO_IMAGE, () => logoSeen());
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  logoMat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, roughness: 0.32, emissiveIntensity: 0.12,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  logoMat.userData.shared = true;
  addShine(logoMat, LOGO_SHINE);
  setLogoColor(LOGO_GOLD);
  return logoMat;
}
/** A logo colour as "#rrggbb"; gold if it is not a colour. */
export function logoColor(v: string | null | undefined): string {
  const c = parseColor(v);
  return c ? colorHex(c) : LOGO_GOLD;
}
/** Paints the logo, on every piece at once: gold shines like metal, any other colour is a plain print (as metal it would look darker than chosen). */
export function setLogoColor(v: string) {
  const color = logoColor(v);
  for (const m of [logoMaterial(), ...inks]) {
    m.color.set(color);
    m.emissive.set(color);
    m.metalness = color === LOGO_GOLD ? 0.75 : 0;
  }
}
/** The logo's look and colour for another picture (print-decals.ts), or only the look, with the colours of the picture; dispose when it is no longer used. */
export function inkMaterial(map: THREE.Texture, ownColors = false): { material: THREE.MeshStandardMaterial; dispose: () => void } {
  const material = logoMaterial().clone();
  material.map = map;
  if (ownColors) {
    material.color.set("#ffffff");
    material.emissive.set("#000000");
    material.metalness = 0;
  }
  addShine(material, LOGO_SHINE); // a clone does not take the shader with it
  if (!ownColors) inks.add(material);
  return { material, dispose: () => { inks.delete(material); material.dispose(); } };
}

/**
 * Logo planes on the two large faces of a flat piece (2 x 2 x 1), or [] for other shapes.
 * Each plane is in 2 x 2 parts, one per cell: the canvas renderer (/webTS) sorts them with the cells they lie on.
 * size: cell size; gap: how far the faces are pulled in (as pieceGeometry).
 */
export function logoDecals(cells: Cell[], pivot: Cell, size: number, gap = 0): THREE.Mesh[] {
  const lo = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...cells.map((c) => c[i])));
  const ext = hi.map((h, i) => h - lo[i] + 1);
  const thin = ext.indexOf(1);
  if (thin < 0 || ext.filter((e) => e === 2).length !== 2) return [];
  const ctr = [0, 1, 2].map((i) => ((lo[i] + hi[i]) / 2 - pivot[i]) * size);
  const side = 2 * size * 0.8;
  return [1, -1].map((sgn) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(side, side, 2, 2), logoMaterial());
    const n = new THREE.Vector3().setComponent(thin, sgn);
    m.position.set(ctr[0], ctr[1], ctr[2]).addScaledVector(n, size / 2 - gap + 0.004);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    // keep the writing upright when the face is the top or the bottom (as the default camera sees it)
    if (thin === 1) m.rotateZ(sgn > 0 ? Math.PI : 0);
    m.name = "logo";
    return m;
  });
}

/** "#d8202f", "d8202f", "#d22" or "d22" -> [r, g, b] 0..1, or null. */
/**
 * The floor that only shows shadows, at height y. The pieces are transparent materials too, so they
 * are sorted with it by distance: it must draw first and write no depth, or a piece that goes below
 * the floor loses the part under it whenever the floor's middle is farther from the camera.
 */
export function shadowFloor(size: number, y: number, opacity: number): THREE.Mesh {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = y;
  floor.receiveShadow = true;
  floor.renderOrder = -1;
  return floor;
}

export function parseColor(s: string | null | undefined): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((s || "").trim());
  if (!m) return null;
  const c = new THREE.Color("#" + m[1]);
  return [c.r, c.g, c.b];
}

/** [r, g, b] 0..1 -> "#rrggbb". */
export function colorHex(c: RGB): string {
  return "#" + new THREE.Color(c[0], c[1], c[2]).getHexString();
}

// ------------------------------------------------------------------ outlines
/** The lines of an outline (pieceEdges) as bars `width` thick, to see them from afar: lines are always 1 pixel. */
export function edgeBars(edges: THREE.BufferGeometry, width: number): THREE.BufferGeometry {
  const p = edges.getAttribute("position").array, h = width / 2;
  const pos: number[] = [], index: number[] = [];
  // the corners of a box by bits (x, y, z), and its faces turned outwards
  const faces = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];
  for (let i = 0; i < p.length; i += 6) {
    const n = pos.length / 3;
    const lo = [0, 1, 2].map((k) => Math.min(p[i + k], p[i + 3 + k]) - h), hi = [0, 1, 2].map((k) => Math.max(p[i + k], p[i + 3 + k]) + h);
    for (let c = 0; c < 8; c++) for (let k = 0; k < 3; k++) pos.push((c >> k) & 1 ? hi[k] : lo[k]);
    for (const [a, b, c, d] of faces) index.push(n + a, n + b, n + c, n + a, n + c, n + d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/**
 * The outline of a piece: only its real edges, where the surface bends. EdgesGeometry alone also draws
 * the lines where a flat face is split into several triangles that do not share their corners (the
 * cells of a face, the groove's strips): those would show as lines inside the piece. Each segment is
 * kept only if the solid around its middle is not a single flat face: the 8 points just around it,
 * one per octant, are tested against the solid (the cubes pulled in by gap, as pieceGeometry draws them).
 */
export function pieceEdges(cells: Cell[], pivot: Cell, size: number, gap = 0): THREE.BufferGeometry {
  const set = new Set(cells.map((c) => c.join()));
  const half = size / 2;
  const cellOf = (t: number, i: number) => Math.floor((t + half) / size + pivot[i]);
  // inside the piece as drawn: the box of radius gap around p fits in the cubes
  const inside = (p: V3) => {
    const lo = p.map((t, i) => cellOf(t - gap, i)), hi = p.map((t, i) => cellOf(t + gap, i));
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) if (!set.has(x + "," + y + "," + z)) return false;
    return true;
  };
  const eps = (gap > 0 ? Math.min(gap, size) : size) * 0.2;
  const real = (m: V3) => {
    const bits: boolean[] = [];
    for (let k = 0; k < 8; k++) bits.push(inside([m[0] + (k & 1 ? eps : -eps), m[1] + (k & 2 ? eps : -eps), m[2] + (k & 4 ? eps : -eps)]));
    // flat: the octants split in two halves along one axis, or all on one side
    for (let axis = 0; axis < 3; axis++) {
      const bit = 1 << axis;
      const a = bits.filter((_, k) => k & bit), b = bits.filter((_, k) => !(k & bit));
      if (a.every((v) => v === a[0]) && b.every((v) => v === b[0])) return false;
    }
    return true;
  };
  const geo = pieceGeometry(cells, pivot, size, gap);
  const edges = new THREE.EdgesGeometry(geo, 1);
  geo.dispose();
  // the faces on both sides of an edge cut it at different points, so it comes out twice in pieces:
  // gather the pieces on each line and draw their union once
  const p = edges.getAttribute("position").array;
  const lines = new Map<string, { axis: number; at: V3; spans: number[][] }>();
  const r = (v: number) => Math.round(v * 1e4) / 1e4;
  for (let i = 0; i < p.length; i += 6) {
    const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]];
    if (!real(a.map((v, j) => (v + b[j]) / 2))) continue;
    const axis = [0, 1, 2].reduce((m, j) => (Math.abs(a[j] - b[j]) > Math.abs(a[m] - b[m]) ? j : m), 0);
    const key = axis + ":" + [0, 1, 2].filter((j) => j !== axis).map((j) => r(a[j])).join();
    if (!lines.has(key)) lines.set(key, { axis, at: a, spans: [] });
    lines.get(key)!.spans.push([Math.min(a[axis], b[axis]), Math.max(a[axis], b[axis])]);
  }
  edges.dispose();
  const out: number[] = [];
  for (const { axis, at, spans } of lines.values()) {
    spans.sort((x, y) => x[0] - y[0]);
    const merged: number[][] = [];
    for (const sp of spans) {
      const last = merged[merged.length - 1];
      if (last && sp[0] <= last[1] + 1e-4) last[1] = Math.max(last[1], sp[1]);
      else merged.push(sp.slice());
    }
    for (const [lo, hi] of merged) {
      const a = at.slice(), b = at.slice();
      a[axis] = lo; b[axis] = hi;
      out.push(...a, ...b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  return g;
}
