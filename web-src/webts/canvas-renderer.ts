// A renderer with the same calls as three.js's WebGLRenderer, drawn with the plain 2D canvas: no WebGL.
// The /webTS copy of the game uses it in place of WebGLRenderer (see webts/three.ts), so the game's
// code stays the same. What it draws:
// - meshes as flat-shaded polygons (one colour per face: hemisphere, ambient, directional, spot and point
//   lights, a simple specular, emissive), sorted far to near (painter's algorithm), back faces culled;
// - line segments (outlines, grids);
// - the shadows on a ShadowMaterial floor (each piece projected on its plane, from the lights that cast);
// - decals (the logo on the square piece: a map and a negative polygonOffset) with their image, tinted by the light.
// Not drawn: normal maps, the rounded-edge shading of the wood shader, shadows on the pieces themselves.
import * as THREE from "three";
import { DepthBuffer } from "./depth.js";
import { prepareGeometry, type Prepared } from "./prepare.js";
import { clipNear, linearToSrgb, smoothstep, distanceAttenuation, cssColor, affineFromTriangles } from "./raster.js";

type RGB = [number, number, number];
/** The logo's shine, as addShine in src/material.ts writes it in userData.shine. */
interface Shine { dir: RGB; bands: number; sharp: number; base: number; glint: number; white: number }

/** One thing to draw, in screen pixels: a polygon, a line, a shadow layer or a textured triangle. */
interface Item {
  layer: number; // drawn in layer order, then far to near
  z: number; // distance from the camera
  seq: number; // keeps the scene order for equal depths
  kind: "poly" | "line" | "shadow" | "tex";
  pts: number[]; // x, y pairs
  color: string;
  alpha: number;
  seal?: boolean; // opaque face: a thin stroke of the same colour hides the seams between faces
  width?: number;
  ws?: number[]; // a line's two distances, for the depth test (absent: drawn whole)
  shadow?: { polys: number[][] };
  tex?: { image: CanvasImageSource; uv: number[]; w: number; h: number };
}

interface Lights {
  hemi: { sky: RGB; ground: RGB; up: THREE.Vector3 }[];
  ambient: RGB;
  dir: { color: RGB; l: THREE.Vector3; cast: boolean; shadow: number }[];
  spot: { color: RGB; pos: THREE.Vector3; d: THREE.Vector3; cone: number; pen: number; dist: number; decay: number; cast: boolean; shadow: number }[];
  point: { color: RGB; pos: THREE.Vector3; dist: number; decay: number }[];
}

const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
const viewProj = new THREE.Matrix4();
const INV_PI = 1 / Math.PI;
const MAX_PIXEL_RATIO = 1.5;
const prepCache = new WeakMap<THREE.BufferGeometry, { version: string; prep: Prepared }>();

/** The average colour of a texture's image (wood grain: the polygons are flat, the grain is not drawn). */
const avgCache = new WeakMap<object, RGB>();
function textureAverage(tex: THREE.Texture | null | undefined): RGB {
  const img = tex?.image as (CanvasImageSource & { width?: number; naturalWidth?: number; complete?: boolean }) | undefined;
  if (!img) return [1, 1, 1];
  const cached = avgCache.get(img);
  if (cached) return cached;
  if ((img as HTMLImageElement).complete === false || (img.width ?? img.naturalWidth ?? 0) === 0) return [1, 1, 1];
  const c = document.createElement("canvas");
  c.width = c.height = 8;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 8, 8);
  const d = g.getImageData(0, 0, 8, 8).data;
  const s: RGB = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++;
  }
  const avg: RGB = n ? [s[0] / n / 255, s[1] / n / 255, s[2] / n / 255] : [1, 1, 1];
  avgCache.set(img, avg);
  return avg;
}

/** A texture's image tinted by a colour (multiply, alpha kept), cached by colour. */
const tintCache = new Map<string, HTMLCanvasElement>();
const imageIds = new WeakMap<object, number>();
let nextImageId = 1;
function tinted(img: CanvasImageSource & { width: number; height: number }, color: RGB): HTMLCanvasElement {
  let id = imageIds.get(img);
  if (!id) imageIds.set(img, (id = nextImageId++));
  const q = color.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 31)) as RGB;
  const key = id + ":" + q.join();
  let c = tintCache.get(key);
  if (c) return c;
  if (tintCache.size > 64) tintCache.clear();
  c = document.createElement("canvas");
  const k = Math.min(1, 512 / Math.max(img.width, img.height));
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, c.width, c.height);
  g.globalCompositeOperation = "multiply";
  g.fillStyle = cssColor(q[0] / 31, q[1] / 31, q[2] / 31);
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(img, 0, 0, c.width, c.height);
  tintCache.set(key, c);
  return c;
}

const rgbOf = (c: THREE.Color, k = 1): RGB => [c.r * k, c.g * k, c.b * k];

export class CanvasRenderer {
  readonly domElement: HTMLCanvasElement;
  readonly isCanvasRenderer = true;
  autoClear = true;
  outputColorSpace: string = THREE.SRGBColorSpace;
  toneMapping: number = THREE.NoToneMapping;
  shadowMap = { enabled: false, type: THREE.PCFShadowMap as number, autoUpdate: true, needsUpdate: false };
  readonly info = { render: { frame: 0, triangles: 0 }, memory: {}, reset() {} };
  readonly capabilities = { getMaxAnisotropy: () => 1, isWebGL2: false };

  private ctx: CanvasRenderingContext2D;
  private pixelRatio = 1;
  private width = 300;
  private height = 150;
  private clearColor = new THREE.Color(0x000000);
  private clearAlpha = 1;
  private viewport = new THREE.Vector4(0, 0, 300, 150);
  private scissor = new THREE.Vector4(0, 0, 300, 150);
  private scissorTest = false;
  private shadowLayer: HTMLCanvasElement | null = null;
  private clipBuf: number[] = [];
  private depth = new DepthBuffer(2);
  // the opaque faces of this render, written in the depth buffer only if a line needs it
  /** the faces drawn of the meshes that carry others (a piece with its logo), for the decals on them */
  private hostFaces = new WeakMap<THREE.Object3D, { box: THREE.Box3; z: number }[]>();
  private depthJobs: { pts: number[]; ws: number[] }[] = [];

  constructor({ canvas, alpha = false }: { canvas?: HTMLCanvasElement; alpha?: boolean; [k: string]: unknown } = {}) {
    this.domElement = canvas || document.createElement("canvas");
    const ctx = this.domElement.getContext("2d", { alpha });
    if (!ctx) throw new Error("Canvas 2D non disponibile");
    this.ctx = ctx;
    this.width = this.domElement.width;
    this.height = this.domElement.height;
    this.viewport.set(0, 0, this.width, this.height);
    this.scissor.set(0, 0, this.width, this.height);
  }

  // ---------------------------------------------------------------- the WebGLRenderer calls the game uses
  getContext() { return this.ctx; }
  getPixelRatio() { return this.pixelRatio; }
  /** At most 1.5: every pixel is painted by the CPU (a phone's 3x screen would cost 4 times as much). */
  setPixelRatio(r: number) {
    this.pixelRatio = Math.min(r, MAX_PIXEL_RATIO);
    this.setSize(this.width, this.height, false);
  }
  getSize(target: THREE.Vector2) { return target.set(this.width, this.height); }
  setSize(w: number, h: number, updateStyle = true) {
    this.width = w;
    this.height = h;
    this.domElement.width = Math.floor(w * this.pixelRatio);
    this.domElement.height = Math.floor(h * this.pixelRatio);
    if (updateStyle) {
      this.domElement.style.width = w + "px";
      this.domElement.style.height = h + "px";
    }
    this.setViewport(0, 0, w, h);
  }
  getDrawingBufferSize(target: THREE.Vector2) { return target.set(this.domElement.width, this.domElement.height); }
  setViewport(x: number | THREE.Vector4, y = 0, w = 0, h = 0) {
    if (typeof x === "object") this.viewport.copy(x);
    else this.viewport.set(x, y, w, h);
  }
  getViewport(target: THREE.Vector4) { return target.copy(this.viewport); }
  setScissor(x: number | THREE.Vector4, y = 0, w = 0, h = 0) {
    if (typeof x === "object") this.scissor.copy(x);
    else this.scissor.set(x, y, w, h);
  }
  getScissor(target: THREE.Vector4) { return target.copy(this.scissor); }
  setScissorTest(on: boolean) { this.scissorTest = on; }
  getScissorTest() { return this.scissorTest; }
  setClearColor(color: THREE.ColorRepresentation, alpha = 1) {
    this.clearColor.set(color);
    this.clearAlpha = alpha;
  }
  getClearColor(target: THREE.Color) { return target.copy(this.clearColor); }
  getClearAlpha() { return this.clearAlpha; }
  setClearAlpha(a: number) { this.clearAlpha = a; }
  clearDepth() {} // no depth buffer: the painter's sort does its job
  clearStencil() {}
  dispose() {}
  compile() {}
  setAnimationLoop(cb: ((t: number) => void) | null) {
    if (!cb) return;
    const loop = (t: number) => { cb(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  /** Paints the clear colour (only inside the scissor box when the scissor test is on). */
  clear() {
    const ctx = this.ctx, pr = this.pixelRatio;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    let x = 0, y = 0, w = this.domElement.width, h = this.domElement.height;
    if (this.scissorTest) {
      const s = this.scissor;
      x = s.x * pr; y = (this.height - s.y - s.w) * pr; w = s.z * pr; h = s.w * pr;
    }
    if (this.clearAlpha < 1) ctx.clearRect(x, y, w, h);
    if (this.clearAlpha > 0) {
      const c = this.outColor(rgbOf(this.clearColor));
      ctx.globalAlpha = this.clearAlpha;
      ctx.fillStyle = cssColor(c[0], c[1], c[2]);
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- drawing a scene
  render(scene: THREE.Object3D, camera: THREE.Camera) {
    if (this.autoClear) this.clear();
    if (scene.matrixWorldAutoUpdate !== false) scene.updateMatrixWorld();
    if (camera.parent === null && camera.matrixWorldAutoUpdate !== false) camera.updateMatrixWorld();
    viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    const ortho = (camera as THREE.OrthographicCamera).isOrthographicCamera === true;

    // the screen box this render draws into, in canvas pixels
    const pr = this.pixelRatio, vp = this.viewport;
    const box = { x: vp.x * pr, y: (this.height - vp.y - vp.w) * pr, w: vp.z * pr, h: vp.w * pr };

    this.depthJobs.length = 0;
    const lights = this.collectLights(scene);
    const items: Item[] = [];
    const casters: THREE.Mesh[] = [];
    const receivers: THREE.Mesh[] = [];
    let seq = 0;
    scene.traverseVisible((o) => {
      if (!camera.layers.test(o.layers)) return;
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material;
        if (m.castShadow) casters.push(m);
        if (!mat || !mat.visible) return;
        if ((mat as THREE.ShadowMaterial).isShadowMaterial) { if (m.receiveShadow) receivers.push(m); return; }
        seq = this.addMesh(m, mat, items, seq, lights, camPos, camDir, ortho, box);
      } else if ((o as THREE.LineSegments).isLineSegments) {
        seq = this.addLines(o as THREE.LineSegments, items, seq, box);
      }
    });
    if (this.shadowMap.enabled)
      for (const r of receivers) seq = this.addShadows(r, casters, lights, items, seq, box);

    // in each layer the faces far to near, then the lines (they are cut where the faces hide them)
    const lineLast = (it: Item) => (it.kind === "line" && it.ws ? 1 : 0);
    items.sort((a, b) => a.layer - b.layer || lineLast(a) - lineLast(b) || b.z - a.z || a.seq - b.seq);
    if (this.depthJobs.length && items.some((it) => it.kind === "line" && it.ws)) {
      // one depth pixel per 2 x 2 page pixels, whatever the pixel ratio
      this.depth.scale = 2 * pr;
      this.depth.resize(this.domElement.width, this.domElement.height);
      this.depth.clear(box.x, box.y, box.w, box.h);
      for (const j of this.depthJobs) this.depth.fill(j.pts, j.ws);
    }
    this.info.render.frame++;
    this.info.render.triangles = items.length;

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.scissorTest) {
      const s = this.scissor;
      ctx.beginPath();
      ctx.rect(s.x * pr, (this.height - s.y - s.w) * pr, s.z * pr, s.w * pr);
      ctx.clip();
    }
    ctx.lineJoin = "round";
    for (const it of items) this.drawItem(it, box);
    ctx.restore();
  }

  private drawItem(it: Item, box: { x: number; y: number; w: number; h: number }) {
    const ctx = this.ctx, p = it.pts;
    ctx.globalAlpha = it.alpha;
    if (it.kind === "shadow") {
      // every shadow polygon in black on a layer of its own, then the layer once at the shadow's strength
      const layer = this.layer(), g = layer.getContext("2d")!;
      // only the box round the shadows, inside the viewport
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const poly of it.shadow!.polys)
        for (let i = 0; i < poly.length; i += 2) {
          x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]);
          y0 = Math.min(y0, poly[i + 1]); y1 = Math.max(y1, poly[i + 1]);
        }
      x0 = Math.max(box.x, Math.floor(x0) - 2); y0 = Math.max(box.y, Math.floor(y0) - 2);
      x1 = Math.min(box.x + box.w, Math.ceil(x1) + 2); y1 = Math.min(box.y + box.h, Math.ceil(y1) + 2);
      if (x1 <= x0 || y1 <= y0) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(x0, y0, x1 - x0, y1 - y0);
      g.fillStyle = "#000";
      // one path: the faces' shadows join without seams (all turn the same way, seen from the same side)
      g.beginPath();
      for (const poly of it.shadow!.polys) {
        g.moveTo(poly[0], poly[1]);
        for (let i = 2; i < poly.length; i += 2) g.lineTo(poly[i], poly[i + 1]);
        g.closePath();
      }
      g.fill("nonzero");
      ctx.drawImage(layer, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      return;
    }
    if (it.kind === "tex") {
      // triangle by triangle: the image meets exactly along their edges, whatever the perspective
      const uv = it.tex!.uv, corners = (from: number[], i: number) => [0, i, i + 2].flatMap((k) => [from[k], from[k + 1]]);
      for (let i = 2; i + 3 < p.length; i += 2) this.drawTexTriangle(corners(p, i), corners(uv, i), it.tex!);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    if (it.kind === "line") {
      if (it.ws) {
        // only the parts not behind an opaque face
        ctx.beginPath();
        const [ax, ay, bx, by] = p;
        for (const [t0, t1] of this.depth.visibleSpans(ax, ay, it.ws[0], bx, by, it.ws[1])) {
          ctx.moveTo(ax + (bx - ax) * t0, ay + (by - ay) * t0);
          ctx.lineTo(ax + (bx - ax) * t1, ay + (by - ay) * t1);
        }
      }
      ctx.strokeStyle = it.color;
      ctx.lineWidth = it.width ?? 1;
      ctx.stroke();
      return;
    }
    ctx.closePath();
    ctx.fillStyle = it.color;
    ctx.fill();
    if (it.seal) {
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  /** The part uv of an image on the screen triangle p, half a pixel wider so no seam shows beside the next one. */
  private drawTexTriangle(p: number[], uv: number[], t: { image: CanvasImageSource; w: number; h: number }) {
    const m = affineFromTriangles(p, uv.map((v, i) => v * (i % 2 ? t.h : t.w)));
    if (!m) return;
    const ctx = this.ctx, cx = (p[0] + p[2] + p[4]) / 3, cy = (p[1] + p[3] + p[5]) / 3;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 6; i += 2) {
      const dx = p[i] - cx, dy = p[i + 1] - cy, k = 1 + 1 / (Math.hypot(dx, dy) || 1);
      ctx.lineTo(cx + dx * k, cy + dy * k);
    }
    ctx.closePath();
    ctx.clip();
    ctx.transform(...m);
    ctx.drawImage(t.image, 0, 0, t.w, t.h);
    ctx.restore();
  }

  private layer(): HTMLCanvasElement {
    const c = (this.shadowLayer ||= document.createElement("canvas"));
    if (c.width !== this.domElement.width || c.height !== this.domElement.height) {
      c.width = this.domElement.width;
      c.height = this.domElement.height;
    }
    return c;
  }

  /** The lights of the scene in world space, intensities times colour. */
  private collectLights(scene: THREE.Object3D): Lights {
    const L: Lights = { hemi: [], ambient: [0, 0, 0], dir: [], spot: [], point: [] };
    scene.traverseVisible((o) => {
      const l = o as THREE.Light;
      if (!l.isLight || !(l.intensity > 0)) return;
      const pos = new THREE.Vector3().setFromMatrixPosition(l.matrixWorld);
      if ((l as THREE.HemisphereLight).isHemisphereLight) {
        const h = l as THREE.HemisphereLight;
        L.hemi.push({ sky: rgbOf(h.color, h.intensity), ground: rgbOf(h.groundColor, h.intensity), up: pos.clone().normalize() });
      } else if ((l as THREE.AmbientLight).isAmbientLight) {
        for (let i = 0; i < 3; i++) L.ambient[i] += rgbOf(l.color, l.intensity)[i];
      } else if ((l as THREE.DirectionalLight).isDirectionalLight) {
        const d = l as THREE.DirectionalLight;
        const t = new THREE.Vector3().setFromMatrixPosition(d.target.matrixWorld);
        L.dir.push({ color: rgbOf(d.color, d.intensity), l: pos.sub(t).normalize(), cast: d.castShadow, shadow: d.shadow?.intensity ?? 1 });
      } else if ((l as THREE.SpotLight).isSpotLight) {
        const s = l as THREE.SpotLight;
        const t = new THREE.Vector3().setFromMatrixPosition(s.target.matrixWorld);
        L.spot.push({
          color: rgbOf(s.color, s.intensity), pos, d: t.sub(pos).normalize(),
          cone: Math.cos(s.angle), pen: Math.cos(s.angle * (1 - s.penumbra)), dist: s.distance, decay: s.decay,
          cast: s.castShadow, shadow: s.shadow?.intensity ?? 1,
        });
      } else if ((l as THREE.PointLight).isPointLight) {
        const p = l as THREE.PointLight;
        L.point.push({ color: rgbOf(p.color, p.intensity), pos, dist: p.distance, decay: p.decay });
      }
    });
    return L;
  }

  /** The colour of a face with normal n at point p (world space), for its material. */
  private shade(mat: THREE.Material, n: THREE.Vector3, p: THREE.Vector3, eye: THREE.Vector3, L: Lights, withMap: boolean): RGB {
    const m = mat as THREE.MeshStandardMaterial;
    const base = rgbOf(m.color ?? new THREE.Color(1, 1, 1));
    if (m.map && !withMap) {
      const a = textureAverage(m.map);
      base[0] *= a[0]; base[1] *= a[1]; base[2] *= a[2];
    }
    if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial || !(m.isMeshStandardMaterial || (mat as THREE.MeshLambertMaterial).isMeshLambertMaterial || (mat as THREE.MeshPhongMaterial).isMeshPhongMaterial))
      return base;
    const metal = m.metalness ?? 0;
    const rough = Math.max(0.05, m.roughness ?? 1);
    const a2 = Math.pow(rough, 4);
    const shin = Math.min(512, Math.max(1, 2 / a2 - 2));
    const f0 = base.map((c) => 0.04 + (c - 0.04) * metal) as RGB;
    const diffK = (1 - metal) * INV_PI;
    const out: RGB = [0, 0, 0];
    const v = tmpA.copy(eye).normalize(); // toward the camera, the same for the whole object
    // light arriving from direction l with colour col (already faded): diffuse plus a Blinn-Phong highlight
    const direct = (l: THREE.Vector3, col: RGB) => {
      const nl = n.dot(l);
      if (nl <= 0) return;
      const h = tmpB.copy(l).add(v).normalize();
      const spec = ((shin + 2) / (8 * Math.PI)) * Math.pow(Math.max(0, n.dot(h)), shin);
      for (let i = 0; i < 3; i++) out[i] += col[i] * nl * (base[i] * diffK + f0[i] * spec);
    };
    for (const h of L.hemi) {
      const k = 0.5 * n.dot(h.up) + 0.5;
      for (let i = 0; i < 3; i++) out[i] += (h.ground[i] + (h.sky[i] - h.ground[i]) * k) * base[i] * diffK;
    }
    for (let i = 0; i < 3; i++) out[i] += L.ambient[i] * base[i] * diffK;
    for (const d of L.dir) direct(d.l, d.color);
    for (const s of L.spot) {
      const l = tmpC.copy(s.pos).sub(p);
      const dist = l.length();
      l.divideScalar(dist || 1);
      const k = smoothstep(s.cone, s.pen, -l.dot(s.d)) * distanceAttenuation(dist, s.dist, s.decay);
      if (k > 0) direct(l, [s.color[0] * k, s.color[1] * k, s.color[2] * k]);
    }
    for (const pt of L.point) {
      const l = tmpC.copy(pt.pos).sub(p);
      const dist = l.length();
      l.divideScalar(dist || 1);
      const k = distanceAttenuation(dist, pt.dist, pt.decay);
      if (k > 0) direct(l, [pt.color[0] * k, pt.color[1] * k, pt.color[2] * k]);
    }
    // the shine of the logo (addShine in material.ts), one value for the whole face
    const s = m.userData.shine as Shine | undefined;
    if (s) {
      const r = tmpB.copy(n).multiplyScalar(2 * n.dot(v)).sub(v);
      const band = Math.pow(0.5 + 0.5 * Math.cos((r.x * s.dir[0] + r.y * s.dir[1] + r.z * s.dir[2]) * s.bands), s.sharp);
      for (let i = 0; i < 3; i++) {
        let light = L.ambient[i];
        for (const h of L.hemi) light += h.ground[i] + (h.sky[i] - h.ground[i]) * (0.5 * n.dot(h.up) + 0.5);
        out[i] += light * INV_PI * (base[i] * (s.base + s.glint * band) + s.white * band);
      }
    }
    if (m.emissive) {
      const e = m.emissiveIntensity ?? 1;
      out[0] += m.emissive.r * e; out[1] += m.emissive.g * e; out[2] += m.emissive.b * e;
    }
    return out;
  }

  private outColor(c: RGB): RGB {
    return this.outputColorSpace === THREE.SRGBColorSpace ? (c.map((x) => linearToSrgb(Math.min(1, Math.max(0, x)))) as RGB) : c;
  }

  /** Clip-space corners of world points (x, y, z flat) -> screen polygon, or null when all behind. */
  private toScreen(clip: number[], n: number, box: { x: number; y: number; w: number; h: number }, out: number[], extra = 0): { pts: number[]; z: number; ws: number[] } | null {
    const stride = 4 + extra;
    const poly = clipNear(clip, n, this.clipBuf, stride);
    const m = poly.length / stride;
    if (m < 2) return null;
    out.length = 0;
    const ws: number[] = [];
    let z = 0;
    for (let i = 0; i < m; i++) {
      const w = poly[i * stride + 3];
      out.push(box.x + ((poly[i * stride] / w + 1) / 2) * box.w, box.y + ((1 - poly[i * stride + 1] / w) / 2) * box.h);
      z += w;
      ws.push(w);
    }
    return { pts: out, z: z / m, ws };
  }

  /** The geometry ready to draw (faces joined and cut to cell size), kept until the geometry changes. */
  private prepared(geo: THREE.BufferGeometry): Prepared | null {
    const pos = geo.getAttribute?.("position") as THREE.BufferAttribute | undefined;
    if (!pos || pos.count === 0) return null;
    const index = geo.getIndex();
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined;
    const version = pos.version + ":" + (index?.version ?? -1) + ":" + pos.count + ":" + (index?.count ?? -1);
    const hit = prepCache.get(geo);
    if (hit && hit.version === version) return hit.prep;
    const xyz = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { xyz[i * 3] = pos.getX(i); xyz[i * 3 + 1] = pos.getY(i); xyz[i * 3 + 2] = pos.getZ(i); }
    let uvs: Float32Array | null = null;
    if (uv) {
      uvs = new Float32Array(uv.count * 2);
      for (let i = 0; i < uv.count; i++) { uvs[i * 2] = uv.getX(i); uvs[i * 2 + 1] = uv.getY(i); }
    }
    const idx = index ? Array.from({ length: index.count }, (_, i) => index.getX(i)) : null;
    const prep = prepareGeometry(xyz, uvs, idx);
    prepCache.set(geo, { version, prep });
    return prep;
  }

  /** The depth of the nearest drawn face of `host` under a part of a decal, or null. */
  private depthUnder(host: THREE.Object3D | null, part: THREE.Box3): number | null {
    let z: number | null = null;
    for (const f of (host && this.hostFaces.get(host)) || []) if ((z === null || f.z < z) && f.box.intersectsBox(part)) z = f.z;
    return z;
  }

  private addMesh(mesh: THREE.Mesh, mat: THREE.Material, items: Item[], seq: number, L: Lights, camPos: THREE.Vector3, camDir: THREE.Vector3, ortho: boolean, box: { x: number; y: number; w: number; h: number }): number {
    const prep = mesh.geometry ? this.prepared(mesh.geometry) : null;
    if (!prep) return seq;
    const transparent = mat.transparent;
    const alpha = transparent ? mat.opacity : 1;
    // colorWrite false: a mesh that only hides what is behind it (written in the depth buffer, not drawn)
    const draw = mat.colorWrite !== false && alpha > 0;
    const writeDepth = mat.depthWrite !== false && mat.depthTest !== false;
    if (!draw && !writeDepth) return seq;
    const count = prep.pos.length / 3;
    const e = mesh.matrixWorld.elements, vpE = viewProj.elements, src = prep.pos;
    // world and clip positions of every corner
    const W = new Float32Array(count * 3), C = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2];
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      W[i * 3] = wx; W[i * 3 + 1] = wy; W[i * 3 + 2] = wz;
      C[i * 4] = vpE[0] * wx + vpE[4] * wy + vpE[8] * wz + vpE[12];
      C[i * 4 + 1] = vpE[1] * wx + vpE[5] * wy + vpE[9] * wz + vpE[13];
      C[i * 4 + 2] = vpE[2] * wx + vpE[6] * wy + vpE[10] * wz + vpE[14];
      C[i * 4 + 3] = vpE[3] * wx + vpE[7] * wy + vpE[11] * wz + vpE[15];
    }
    const side = (mat as THREE.MeshBasicMaterial).side ?? THREE.FrontSide;
    const layer = mat.depthTest === false ? 1 + mesh.renderOrder : mesh.renderOrder < 0 ? -1 : 0;
    const flip = mesh.matrixWorld.determinant() < 0 ? -1 : 1;
    // a decal (the logo): its image, tinted by the light
    const map = (mat as THREE.MeshStandardMaterial).map;
    const img = map?.image as (CanvasImageSource & { width: number; height: number; complete?: boolean }) | undefined;
    const decal = !!map && mat.polygonOffset && mat.polygonOffsetFactor < 0;
    const textured = !!(img && prep.uv && decal && img.width > 0 && (img as HTMLImageElement).complete !== false);
    if (decal && !textured) return seq; // its image has not arrived yet: no plain plate in its place
    const faces: { box: THREE.Box3; z: number }[] | null = mesh.children.length ? [] : null;
    if (faces) this.hostFaces.set(mesh, faces);
    /** The box in the world of a face's corners, each moved a little towards its middle (k). */
    const boxOf = (vs: number[], k = 0) => new THREE.Box3().setFromPoints(vs.map((v) => new THREE.Vector3(W[v * 3], W[v * 3 + 1], W[v * 3 + 2]).lerp(ctr, k)));
    const n = new THREE.Vector3(), ctr = new THREE.Vector3();
    const clip: number[] = [];
    // one colour per face: the pieces cut from it share the colour of its first piece seen
    const faceColor = new Map<number, RGB>();
    // the highlight seen from the object's middle: its faces in one plane get the same colour
    const eye = ortho ? camDir.clone().negate() : camPos.clone().sub(new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld));
    for (let pi = 0; pi < prep.polys.length; pi++) {
      const vs = prep.polys[pi];
      const a = vs[0];
      // the face normal from its first three corners
      const ux = W[vs[1] * 3] - W[a * 3], uy = W[vs[1] * 3 + 1] - W[a * 3 + 1], uz = W[vs[1] * 3 + 2] - W[a * 3 + 2];
      const vx = W[vs[2] * 3] - W[a * 3], vy = W[vs[2] * 3 + 1] - W[a * 3 + 1], vz = W[vs[2] * 3 + 2] - W[a * 3 + 2];
      n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize().multiplyScalar(flip);
      ctr.set(0, 0, 0);
      for (const v of vs) { ctr.x += W[v * 3]; ctr.y += W[v * 3 + 1]; ctr.z += W[v * 3 + 2]; }
      ctr.divideScalar(vs.length);
      const facing = ortho ? -n.dot(camDir) : n.x * (camPos.x - ctr.x) + n.y * (camPos.y - ctr.y) + n.z * (camPos.z - ctr.z);
      if (side === THREE.FrontSide && facing <= 0) continue;
      if (side === THREE.BackSide && facing >= 0) continue;
      if (facing < 0) n.negate(); // a double-sided face seen from behind is lit from its other side
      clip.length = 0;
      for (const v of vs) clip.push(C[v * 4], C[v * 4 + 1], C[v * 4 + 2], C[v * 4 + 3]);
      const s = this.toScreen(clip, vs.length, box, []);
      if (!s || s.pts.length < 6) continue;
      if (writeDepth) this.depthJobs.push({ pts: s.pts, ws: s.ws });
      if (!draw) continue;
      let c = faceColor.get(prep.face[pi]);
      if (!c) faceColor.set(prep.face[pi], (c = this.outColor(this.shade(mat, n, ctr, eye, L, textured))));
      if (textured && s.pts.length === vs.length * 2) {
        const image = tinted(img!, c), uv = prep.uv!;
        items.push({
          // at the depth of the faces it lies on, and after them (smaller, so that it does not touch those beside)
          layer, z: this.depthUnder(mesh.parent, boxOf(vs, 0.05).expandByScalar(0.02)) ?? s.z, seq: seq++, kind: "tex", alpha, color: "", pts: s.pts,
          tex: { image, uv: vs.flatMap((v) => [uv[v * 2], 1 - uv[v * 2 + 1]]), w: image.width, h: image.height },
        });
        continue;
      }
      faces?.push({ box: boxOf(vs), z: s.z });
      items.push({ layer, z: s.z, seq: seq++, kind: "poly", pts: s.pts, color: cssColor(c[0], c[1], c[2]), alpha, seal: alpha >= 1 });
    }
    return seq;
  }

  private addLines(line: THREE.LineSegments, items: Item[], seq: number, box: { x: number; y: number; w: number; h: number }): number {
    const mat = (Array.isArray(line.material) ? line.material[0] : line.material) as THREE.LineBasicMaterial;
    if (!mat || !mat.visible) return seq;
    const alpha = mat.transparent ? mat.opacity : 1;
    if (alpha <= 0) return seq;
    const geo = line.geometry as THREE.BufferGeometry | undefined;
    const pos = geo?.getAttribute?.("position") as THREE.BufferAttribute | undefined;
    if (!geo || !pos || pos.count < 2) return seq;
    const index = geo.getIndex();
    const count = index ? index.count : pos.count;
    const m = new THREE.Matrix4().multiplyMatrices(viewProj, line.matrixWorld).elements;
    const c = this.outColor(rgbOf(mat.color));
    const color = cssColor(c[0], c[1], c[2]);
    const layer = mat.depthTest === false ? 1 + line.renderOrder : line.renderOrder < 0 ? -1 : 0;
    const clip: number[] = [];
    const id = (i: number) => (index ? index.getX(i) : i);
    for (let i = 0; i + 1 < count; i += 2) {
      clip.length = 0;
      for (const v of [id(i), id(i + 1)]) {
        const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
        clip.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]);
      }
      const s = this.toScreen(clip, 2, box, []);
      if (!s || s.pts.length < 4) continue;
      items.push({
        layer, z: (s.ws[0] + s.ws[1]) / 2, seq: seq++, kind: "line", pts: s.pts.slice(0, 4), color, alpha,
        width: Math.max(1, this.pixelRatio), ws: mat.depthTest === false ? undefined : s.ws.slice(0, 2),
      });
    }
    return seq;
  }

  /** The shadows on a ShadowMaterial plane: the faces of every caster, projected along the light on it. */
  private addShadows(floor: THREE.Mesh, casters: THREE.Mesh[], L: Lights, items: Item[], seq: number, box: { x: number; y: number; w: number; h: number }): number {
    const mat = floor.material as THREE.ShadowMaterial;
    const pn = new THREE.Vector3(0, 0, 1).transformDirection(floor.matrixWorld);
    const pd = pn.dot(new THREE.Vector3().setFromMatrixPosition(floor.matrixWorld));
    const vpE = viewProj.elements;
    const sources = [
      ...L.dir.filter((d) => d.cast).map((d) => ({ dir: d.l.clone().negate() as THREE.Vector3 | null, pos: null as THREE.Vector3 | null, k: d.shadow })),
      ...L.spot.filter((s) => s.cast).map((s) => ({ dir: null as THREE.Vector3 | null, pos: s.pos as THREE.Vector3 | null, k: s.shadow })),
    ];
    const layer = floor.renderOrder < 0 ? -1 : 0;
    const ray = new THREE.Vector3(), w = new THREE.Vector3();
    for (const src of sources) {
      const polys: number[][] = [];
      for (const m of casters) {
        const mat2 = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material;
        if (!mat2?.visible || (mat2.transparent && mat2.opacity <= 0)) continue;
        const prep = m.geometry ? this.prepared(m.geometry) : null;
        if (!prep) continue;
        const count = prep.pos.length / 3, e = m.matrixWorld.elements, p = prep.pos;
        // every corner dropped on the plane along the light (front: the plane is ahead of it)
        const P = new Float32Array(count * 4), Wv = new Float32Array(count * 3), front = new Uint8Array(count);
        for (let i = 0; i < count; i++) {
          const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
          w.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
          Wv[i * 3] = w.x; Wv[i * 3 + 1] = w.y; Wv[i * 3 + 2] = w.z;
          if (src.dir) ray.copy(src.dir);
          else ray.copy(w).sub(src.pos!).normalize();
          const dn = pn.dot(ray);
          const t = (pd - pn.dot(w)) / dn;
          front[i] = dn < 0 && t >= -1e-4 ? 1 : 0;
          w.addScaledVector(ray, Math.max(0, t));
          P[i * 4] = vpE[0] * w.x + vpE[4] * w.y + vpE[8] * w.z + vpE[12];
          P[i * 4 + 1] = vpE[1] * w.x + vpE[5] * w.y + vpE[9] * w.z + vpE[13];
          P[i * 4 + 2] = vpE[2] * w.x + vpE[6] * w.y + vpE[10] * w.z + vpE[14];
          P[i * 4 + 3] = vpE[3] * w.x + vpE[7] * w.y + vpE[11] * w.z + vpE[15];
        }
        const clip: number[] = [];
        for (const vs of prep.polys) {
          if (!vs.every((v) => front[v])) continue;
          // only the faces turned toward the light: their shadows cover the same ground as the whole piece
          const [a, b, c] = vs;
          const ux = Wv[b * 3] - Wv[a * 3], uy = Wv[b * 3 + 1] - Wv[a * 3 + 1], uz = Wv[b * 3 + 2] - Wv[a * 3 + 2];
          const vx = Wv[c * 3] - Wv[a * 3], vy = Wv[c * 3 + 1] - Wv[a * 3 + 1], vz = Wv[c * 3 + 2] - Wv[a * 3 + 2];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const lx = src.dir ? -src.dir.x : src.pos!.x - Wv[a * 3], ly = src.dir ? -src.dir.y : src.pos!.y - Wv[a * 3 + 1], lz = src.dir ? -src.dir.z : src.pos!.z - Wv[a * 3 + 2];
          if (nx * lx + ny * ly + nz * lz <= 0) continue;
          clip.length = 0;
          for (const v of vs) clip.push(P[v * 4], P[v * 4 + 1], P[v * 4 + 2], P[v * 4 + 3]);
          const s = this.toScreen(clip, vs.length, box, []);
          if (s && s.pts.length >= 6) polys.push(s.pts);
        }
      }
      if (polys.length) items.push({ layer, z: 1e30, seq: seq++, kind: "shadow", pts: [], color: "#000", alpha: mat.opacity * src.k, shadow: { polys } });
    }
    return seq;
  }
}
