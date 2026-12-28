// Draws the print on the faces of a figure (face-print.ts) on the pieces that lie there: each piece gets the part of the
// picture that falls on its cells. The ink is that of the logo on the square piece (material.ts), its colour too; an uploaded image
// keeps its own colours.
import * as THREE from "../vendor/three.module.min.js";
import { key, type Cell } from "./game.js";
import { printedSide, step, SIDES, type FacePrint, type Print, type PrintedSide } from "./face-print.js";
import { inkMaterial } from "./material.js";
import { picture } from "./print-picture.js";

const BLANK = 0.04; // left blank along the border of a piece, in cells: the edge is rounded there
const LIFT = 0.004; // over the wood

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
  /** The parts on a piece with these cells of the figure, one mesh for each picture that falls on it. gap: as in pieceGeometry. */
  on(cells: Cell[], origin: Cell, size: number, gap: number): THREE.Mesh[];
  /**
   * Makes parts that have just been put on appear shining: call the answer at each frame with the seconds gone by,
   * until it gives false. stop: at once in their final look.
   */
  shine(parts: THREE.Mesh[]): { step: (dt: number) => boolean; stop: () => void };
  /** The same pictures drawn again where they are asked now; the parts stay on the pieces. */
  move(print: FacePrint): void;
  /** Frees the pictures (the meshes are of who asked for them). */
  dispose(): void;
}
/** seen(): the pictures are ready; until then the meshes do not show. */
export function printDecals(print: FacePrint, figure: Cell[], seen: () => void = () => {}): PrintDecals {
  const layers = new Map<string, number>(); // how many pictures a side has so far
  const pictures = print.map((asked) => {
    const { side, image } = asked, on = printedSide(figure, side), texture = new THREE.Texture(), layer = layers.get(side) ?? 0;
    layers.set(side, layer + 1);
    texture.colorSpace = image ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = 8;
    const ink = inkMaterial(texture, !!image);
    ink.material.visible = false;
    let drawings = 0; // those asked: only the last counts
    const draw = (now: Print) => {
      const mine = ++drawings;
      picture(on, now).then((canvas) => {
        if (mine !== drawings) return;
        texture.image = canvas;
        texture.needsUpdate = true;
        ink.material.visible = true;
        seen();
      }).catch(() => { /* no picture: plain pieces */ });
    };
    draw(asked);
    return { on, layer, texture, ink, draw, drawn: JSON.stringify(asked.place), stop: () => { drawings = 0; } };
  });
  return {
    on: (cells, origin, size, gap) => pictures.flatMap(({ on, layer, ink }) => {
      const geometry = partGeometry(on, cells, origin, size, gap);
      if (!geometry) return [];
      const mesh = new THREE.Mesh(geometry, ink.material);
      mesh.name = "print";
      mesh.renderOrder = layer * 0.01; // over those before it on the same side
      return [mesh];
    }),
    shine(parts) {
      // a material of their own for as long as it lasts: the others share theirs
      const own = parts.map((mesh) => {
        const ink = mesh.material as THREE.MeshStandardMaterial, copy = inkMaterial(ink.map!, ink.map!.colorSpace === THREE.SRGBColorSpace);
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
          if (own.length && own.every(({ ink }) => !ink.visible)) return true; // no picture is ready: it begins when one is
          if ((t += dt) >= FLASH.seconds) { stop(); return false; }
          const k = flash(t / FLASH.seconds);
          for (const { ink, copy: { material } } of own) {
            material.visible = ink.visible;
            material.opacity = Math.min(1, t / FLASH.fade);
            material.emissive.copy(ink.color).lerp(white, 0.6 * k);
            material.emissiveIntensity = ink.emissiveIntensity + FLASH.light * k;
          }
          return own.length > 0;
        },
      };
    },
    move(now) {
      pictures.forEach((p, i) => {
        const place = JSON.stringify(now[i].place);
        if (place !== p.drawn) { p.drawn = place; p.draw(now[i]); }
      });
    },
    dispose: () => { for (const { texture, ink, stop } of pictures) { stop(); texture.dispose(); ink.dispose(); } },
  };
}
