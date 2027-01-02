// The gestures: which way a piece may move or turn, as seen on the screen.
import * as THREE from "../../vendor/three.module.min.js";
import type { Cell, Piece } from "../game.js";
import { S } from "./current-game.js";
import { cellToWorld, toScreen } from "./scene.js";
import type { Swing } from "./piece-view.js";
import { viewOf } from "./views.js";
import { camAxes, turnsOf } from "./moves.js";

// A piece taken near its middle moves, taken by its edge it turns (round one axis per drag); it follows the
// pointer all along, and settles in the nearest cell or orientation when let go.
// Both offer only gestures that look different from this view: for each of the 3 grid axes the screen
// direction it gives is worked out (a cell's step for a move, the path of the grabbed point for a
// quarter turn, on a ball of a set size round the piece). One that barely shows, or that runs too close to another, is left out: of two alike
// the one that shows best (the longer on the screen) stays. The drag goes with the closest one left;
// while dragging, the ones left are drawn as arrows (the turns as the arcs the grabbed point would follow).
// Shift + drag: only away / near. Right button drawn in a circle: turns around the view axis (two fingers
// twisting on a touch screen). Double click: a quarter turn. A card dragged up out of the tray puts its
// piece under the pointer; a piece pushed right out of the box goes back to the tray.
const MIN_SHARE = 0.35; // a gesture shorter than this share of the longest one is left out
const MIN_APART = Math.cos(THREE.MathUtils.degToRad(25)); // two gestures closer than 25 degrees: keep one
export const AXES3: Cell[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** A point on the screen, in pixels. */
export interface Pt { x: number; y: number }
/**
 * A move or turn on offer: the grid axis, its direction on the screen (v) and how long it shows; turns also the arcs, one for each
 * way, and the quarter turns each makes. */
export interface GestureOption { axis: Cell; v: Pt; len: number; arcs?: TurnArc[] }
/** A turn one way (+1 / -1): the path the grabbed point follows and how many quarter turns it makes. */
interface TurnArc { sign: number; quarters: number; pts: Pt[] }
/** An option and its way (+1 / -1). */
export interface Chosen { o: GestureOption; sign: number; cos?: number }
/** What every drag keeps: the pointer, the piece, where it is held, another piece clicked inside its circle, or no piece at all (off); taken: this press took it in hand. */
interface DragBase { id: number; piece: Piece; grabLocal?: THREE.Vector3; px?: number; py?: number; other?: Piece | null; off?: boolean; sx?: number; sy?: number; done?: boolean; taken?: boolean }
/**
 * Moving. held: the point it is held by, from its first cell; ax, ay: where the pointer is when that point is where
 * the game has it. axes: the one or two it goes along; offer: the moves to choose them from; moved: it went a step;
 * near: never out of the box as far as the tray.
 */
export interface MoveDrag extends DragBase { kind: "move"; offer: "all" | "depth" | "axis"; near?: boolean; held: THREE.Vector3; ax: number; ay: number; axes: Cell[]; moved?: boolean }
/**
 * Taken by the edge: the piece turns with the pointer along one of the arcs on offer. Pressed at x0, y0;
 * centre: the piece's circle, still while it turns.
 */
export interface EdgeDrag extends DragBase { kind: "edge"; x0: number; y0: number; centre: Pt; options: GestureOption[]; live?: { o: GestureOption; spin: Spin; lx: number; ly: number } }
/** The right button drawn in a circle round the piece. */
export interface RotDrag extends DragBase, Spin { kind: "rot"; cx: number; cy: number }
/** Turning along a line of the screen: round this grid axis, a positive turn as the pointer goes along v (from x, y). */
export interface Rail { axis: Cell; v: Pt; x: number; y: number }
/**
 * A turn that follows the pointer, round the view axis unless on a rail. ang: the pointer's angle; acc: how far it turned
 * in all, speed: how fast now (radians per ms, at the time `at`); live, once it began: the turn on the screen and how
 * much of it is made in the game.
 */
export interface Spin { ang: number; acc: number; speed?: number; at?: number; rail?: Rail; live?: { piece: Piece; axis: Cell; swing: Swing; made: number } }
export const len2 = (v: Pt) => Math.hypot(v.x, v.y);
/** Screen pixels of one cell along a grid axis, from where the piece is (held: of the point that far from its first cell). */
export function screenStep(piece: Piece, axis: Cell, held = new THREE.Vector3()): Pt {
  const at = (pos: Cell) => toScreen(cellToWorld(pos).add(held)), a = at(piece.pos), b = at(piece.pos.map((v, i) => v + axis[i]));
  return { x: b.x - a.x, y: b.y - a.y };
}
/** Keeps the options that look different: longest first, none too short, none too close to one kept. */
function distinct(options: GestureOption[]) {
  options.sort((p, q) => q.len - p.len);
  const kept: GestureOption[] = [];
  for (const o of options) {
    if (!options.length || o.len < MIN_SHARE * options[0].len || o.len < 4) continue;
    if (kept.some((k) => Math.abs((k.v.x * o.v.x + k.v.y * o.v.y) / (len2(k.v) * len2(o.v))) > MIN_APART)) continue;
    kept.push(o);
  }
  return kept;
}
/** The moves this view offers: grid axes with their screen step, distinct from each other. */
export function moveOptions(piece: Piece, held?: THREE.Vector3) {
  return distinct(AXES3.map((a) => { const v = screenStep(piece, a, held); return { axis: a, v, len: len2(v) }; }));
}
/** A move along this axis alone. Looking straight along it the piece barely moves on the screen: then up means away (or up). */
export function axisOption(piece: Piece, axis: Cell, held?: THREE.Vector3): GestureOption {
  const v = screenStep(piece, axis, held), { r, f } = camAxes();
  // a cell seen from the front, in pixels
  const c = centreOf(piece), at = toScreen(c), side = toScreen(c.add(r.multiplyScalar(S)));
  const cell = Math.max(24, Math.hypot(side.x - at.x, side.y - at.y)), len = Math.max(len2(v), 0.4 * cell);
  if (len2(v) > 0.4 * cell) return { axis, v, len };
  const away = axis[1] ? axis[1] : Math.sign(axis[0] * f.x + axis[2] * f.z) || 1;
  return { axis, v: { x: 0, y: -cell * away }, len };
}
/** The middle of a piece in the world. */
export function centreOf(piece: Piece) {
  const v = viewOf(piece);
  v.mesh.geometry.computeBoundingBox();
  return v.mesh.localToWorld(v.mesh.geometry.boundingBox!.getCenter(new THREE.Vector3()));
}
/**
 * The turns this view offers to a piece grabbed at (x, y): per axis, the arcs the point would follow.
 * The point is taken on a ball round the piece, a little larger than its circle, and not on the piece
 * itself: so the arcs are as long, and as easy to tell apart, for any piece, zoom and grabbed point.
 */
export function turnOptions(piece: Piece, x: number, y: number) {
  const c = centreOf(piece), at = toScreen(c), { r: right, u: up, f } = camAxes();
  const edge = toScreen(c.clone().add(right));
  const px = Math.hypot(edge.x - at.x, edge.y - at.y); // pixels of one world unit, where the piece is
  const R = zoneRadius(), ball = BALL * R;
  const dist = Math.hypot(x - at.x, y - at.y), k = dist > R ? R / dist : 1; // off the circle: from its rim
  const dx = (x - at.x) * k, dy = (y - at.y) * k;
  const grab = right.multiplyScalar(dx / px).addScaledVector(up, -dy / px).addScaledVector(f, -Math.sqrt(ball * ball - dx * dx - dy * dy) / px);
  const start = toScreen(grab.clone().add(c));
  const turns = turnsOf(piece);
  const opts: GestureOption[] = [];
  for (const axis of AXES3) {
    const A = new THREE.Vector3(axis[0], axis[1], axis[2]);
    // drawn from the pointer
    const arc = (sign: number) => Array.from({ length: 13 }, (_, i) => {
      const q = toScreen(grab.clone().applyAxisAngle(A, (sign * i * Math.PI) / 24).add(c));
      return { x: q.x + x - start.x, y: q.y + y - start.y };
    });
    const arcs = [1, -1].map((sign): TurnArc => ({ sign, quarters: turns(axis.map((v) => v * sign)), pts: arc(sign) }));
    const plus = arcs[0].pts;
    let len = 0;
    for (let i = 1; i < plus.length; i++) len += Math.hypot(plus[i].x - plus[i - 1].x, plus[i].y - plus[i - 1].y);
    // the way the point starts off: what the drag is compared with
    const v = { x: plus[2].x - plus[0].x, y: plus[2].y - plus[0].y };
    if (len2(v) > 1e-6) opts.push({ axis, v, len, arcs });
  }
  return distinct(opts);
}
/** The option and sign whose direction is closest to the drag, if close enough (within 60 degrees). */
export function closest(options: GestureOption[], dx: number, dy: number) {
  const l = Math.hypot(dx, dy);
  let best: (Chosen & { cos: number }) | null = null;
  for (const o of options)
    for (const sign of o.arcs ? o.arcs.map((t) => t.sign) : [1, -1]) {
      const cos = (sign * (o.v.x * dx + o.v.y * dy)) / (len2(o.v) * l || 1);
      if (cos > 0.5 && (!best || cos > best.cos)) best = { o, sign, cos };
    }
  return best;
}

// Middle or edge: a piece taken near its middle moves, taken by its edge it turns.
// The circle has one size on the screen, for every piece, figure, view and zoom: only the window counts.
const ZONE = { share: 0.135, min: 84, max: 120 }; // radius: share of the window's short side, in pixels
export const zoneRadius = () => THREE.MathUtils.clamp(ZONE.share * Math.min(window.innerWidth, window.innerHeight), ZONE.min, ZONE.max);
export const MIDDLE = 0.45; // share of the circle's radius that counts as the middle
export const BALL = 1.15; // the ball the turns are drawn on, in circle radii (see turnOptions)
