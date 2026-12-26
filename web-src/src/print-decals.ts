// Draws the print on the faces of a figure (face-print.ts) on the pieces that lie there: each piece gets the part of the
// picture that falls on its cells. The ink is that of the logo on the square piece (material.ts), its colour too.
import * as THREE from "../vendor/three.module.min.js";
import { key, type Cell } from "./game.js";
import { printedSide, step, SIDES, type FacePrint, type PrintedSide } from "./face-print.js";
import { LOGO_IMAGE, inkMaterial } from "./material.js";

const PIXELS = 1024; // the longer side of a picture
const MARGIN = 0.06; // left blank round the picture, as a share of the shorter side
const BLANK = 0.04; // left blank along the border of a piece, in cells: the edge is rounded there
const LIFT = 0.004; // over the wood

let logoImage: Promise<HTMLImageElement> | null = null;
const loadLogo = () => (logoImage ??= new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => { logoImage = null; no(new Error("logo not loaded")); };
  img.src = LOGO_IMAGE;
}));

/** The logo as large as it fits, repeated along a side at least twice as long as it is high. */
function drawLogo(g: CanvasRenderingContext2D, w: number, h: number, img: HTMLImageElement) {
  const short = Math.min(w, h), copies = Math.floor(Math.max(w, h) / short), size = short * (1 - 2 * MARGIN);
  for (let i = 0; i < copies; i++) {
    const along = (i + 0.5) / copies;
    g.drawImage(img, (w >= h ? along * w : w / 2) - size / 2, (w >= h ? h / 2 : along * h) - size / 2, size, size);
  }
}

/** The words in these many lines, of about the same length. */
function wrap(words: string[], lines: number): string[] {
  const target = words.join(" ").length / lines, out: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && out.length < lines - 1 && line.length + 1 + w.length / 2 > target) { out.push(line); line = w; }
    else line = line ? line + " " + w : w;
  }
  return [...out, line];
}

/** The text in the number of lines that lets it be largest. */
function drawText(g: CanvasRenderingContext2D, w: number, h: number, text: string) {
  const font = (px: number) => `800 ${px}px system-ui, "Segoe UI", Roboto, Arial, sans-serif`;
  const LINE = 1.05, pad = Math.min(w, h) * MARGIN, words = text.split(" ");
  g.font = font(100);
  const best = words.map((_, i) => {
    const lines = wrap(words, i + 1), wide = Math.max(...lines.map((l) => g.measureText(l).width)) / 100;
    return { lines, size: Math.min((w - 2 * pad) / wide, (h - 2 * pad) / (lines.length * LINE)) };
  }).reduce((a, b) => (b.size > a.size ? b : a));
  g.font = font(best.size);
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  best.lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (best.lines.length - 1) / 2) * best.size * LINE));
}

/** The picture of a side, in white: the material gives the colour. */
async function picture({ width, height }: PrintedSide, text: string): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas"), k = PIXELS / Math.max(width, height);
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const g = canvas.getContext("2d")!;
  if (text) drawText(g, canvas.width, canvas.height, text);
  else drawLogo(g, canvas.width, canvas.height, await loadLogo());
  return canvas;
}

/** The part of a side's picture on a piece, or null when the piece is not there. Positions: from the cell `origin`. */
function partGeometry(on: PrintedSide, cells: Cell[], origin: Cell, size: number, gap: number): THREE.BufferGeometry | null {
  const { n, u, v } = SIDES[on.side], own = new Set(cells.map(key));
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const edge = 0.5 - gap / size - BLANK, out = size / 2 - gap + LIFT;
  for (const c of cells) {
    const at = on.at.get(key(c));
    if (!at) continue;
    // up to the next cell where the piece goes on, short of its border elsewhere
    const reach = (d: readonly number[], k: number) => k * (own.has(key(step(c, d, k))) ? 0.5 : edge);
    const [x0, x1, y0, y1] = [reach(u, -1), reach(u, 1), reach(v, -1), reach(v, 1)], first = pos.length / 3;
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
      for (let i = 0; i < 3; i++) pos.push((c[i] - origin[i] + u[i] * x + v[i] * y) * size + n[i] * out);
      nor.push(...n);
      uv.push((at.x + 0.5 + x) / on.width, (at.y + 0.5 + y) / on.height);
    }
    idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const FLASH = { seconds: 1.4, fade: 0.25, light: 1.3 };
/** The light of a print that has just appeared, at u (0..1): bright at once, twinkling while it dies out. */
const flash = (u: number) => (1 - u) ** 1.5 * (0.7 + 0.3 * Math.cos(u * Math.PI * 6));

/** The print of a figure, ready to be put on its pieces. */
export interface PrintDecals {
  /** The parts on a piece with these cells of the figure, one mesh for each side it lies on. gap: as in pieceGeometry. */
  on(cells: Cell[], origin: Cell, size: number, gap: number): THREE.Mesh[];
  /**
   * Makes parts that have just been put on appear shining: call the answer at each frame with the seconds gone by,
   * until it gives false. stop: at once in their final look.
   */
  shine(parts: THREE.Mesh[]): { step: (dt: number) => boolean; stop: () => void };
  /** Frees the pictures (the meshes are of who asked for them). */
  dispose(): void;
}
/** seen(): the pictures are ready; until then the meshes do not show. */
export function printDecals(print: FacePrint, figure: Cell[], seen: () => void = () => {}): PrintDecals {
  const sides = print.sides.map((side) => {
    const on = printedSide(figure, side), texture = new THREE.Texture();
    texture.colorSpace = THREE.NoColorSpace;
    texture.anisotropy = 8;
    const ink = inkMaterial(texture);
    ink.material.visible = false;
    picture(on, print.text).then((image) => {
      texture.image = image;
      texture.needsUpdate = true;
      ink.material.visible = true;
      seen();
    }).catch(() => { /* no picture: plain pieces */ });
    return { on, texture, ink };
  });
  return {
    on: (cells, origin, size, gap) => sides.flatMap(({ on, ink }) => {
      const geometry = partGeometry(on, cells, origin, size, gap);
      if (!geometry) return [];
      const mesh = new THREE.Mesh(geometry, ink.material);
      mesh.name = "print";
      return [mesh];
    }),
    shine(parts) {
      // a material of their own for as long as it lasts: the others share theirs
      const own = parts.map((mesh) => {
        const ink = mesh.material as THREE.MeshStandardMaterial, copy = inkMaterial(ink.map!);
        copy.material.visible = false;
        mesh.material = copy.material;
        return { mesh, ink, copy };
      });
      const white = new THREE.Color(1, 1, 1);
      let t = 0;
      const stop = () => { for (const { mesh, ink, copy } of own.splice(0)) { mesh.material = ink; copy.dispose(); } };
      return {
        stop,
        step(dt) {
          if (own.some(({ ink }) => !ink.visible)) return true; // the picture is not ready: it begins when it is
          if ((t += dt) >= FLASH.seconds) { stop(); return false; }
          const k = flash(t / FLASH.seconds);
          for (const { ink, copy: { material } } of own) {
            material.visible = true;
            material.opacity = Math.min(1, t / FLASH.fade);
            material.emissive.copy(ink.color).lerp(white, 0.6 * k);
            material.emissiveIntensity = ink.emissiveIntensity + FLASH.light * k;
          }
          return own.length > 0;
        },
      };
    },
    dispose: () => { for (const { texture, ink } of sides) { texture.dispose(); ink.dispose(); } },
  };
}
