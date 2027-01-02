// The piece that turns with the pointer: held by the edge (turnTo), by a circle of the right button or two fingers
// twisting (turnBy), along a line (turnAlong, «SketchUp»). On the screen it turns as far as the pointer goes, as many
// times round as it likes; in the game it stands in the orientation nearest to that, and there it settles when let go.
import type { Cell, Piece } from "../game.js";
import { settings } from "./settings.js";
import { game } from "./current-game.js";
import { viewOf } from "./views.js";
import { camAxes, gridAxes, turnsOf } from "./moves.js";
import { BALL, closest, len2, turnOptions, zoneRadius, type EdgeDrag, type GestureOption, type Spin } from "./gesture-options.js";
import { drawTurnGuide } from "./arrows.js";
import { provide } from "./links.js";

const SPIN_START = 0.2; // round the view axis: the angle (radians) from which the piece follows
const LINE_PX = 80; // along a line: the pixels of a quarter turn
const START = 8; // by the edge: the pixels from which the piece follows,
const CHOOSE = 30; // and up to which the drag may still go for another axis
const WHEEL = 0.6; // an axis this much toward the viewer (1: straight) turns the piece like a wheel: round its middle
// The share of the way to the next orientation that takes the piece there: while held, and when let go, if going on
// from where it was taken or back to it. Going on needs less: a short quick drag is a turn.
const MADE = 0.55, LET = { on: 0.35, back: 0.5 };
const FLICK = { ms: 100, most: 0.35, still: 80 }; // let go in motion it goes on for so long, at most so far (radians); not after such a pause

/** The quarter turns to the next orientation, in radians. */
const nextTurn = (piece: Piece, axis: Cell, sign: number) => (turnsOf(piece)(axis.map((v) => v * sign)) * Math.PI) / 2;
function makeTurn(live: NonNullable<Spin["live"]>, sign: number, angle: number) {
  game.rotate(live.piece, live.axis.map((v) => v * sign), Math.round(angle / (Math.PI / 2)));
  live.made += sign * angle;
}
/** The pointer went on by this angle. */
function spin(t: Spin, piece: Piece, angle: number, axis: Cell, start = SPIN_START) {
  const by = angle * settings.sens, now = performance.now(), ms = Math.max(1, now - (t.at ?? now));
  t.acc += by;
  t.speed = ms > FLICK.still ? 0 : (t.speed ?? 0) + (by / ms - (t.speed ?? 0)) * Math.min(1, ms / 40);
  t.at = now;
  if (!t.live) {
    if (Math.abs(t.acc) < start) return; // two fingers zooming always twist a little
    t.live = { piece, axis, swing: viewOf(piece).swing(axis, 0, true), made: 0 };
  }
  for (let n = 0; n < 8; n++) {
    const left = t.acc - t.live.made, sign = Math.sign(left), next = nextTurn(piece, t.live.axis, sign);
    if (Math.abs(left) < next * MADE) break;
    makeTurn(t.live, sign, next);
  }
  t.live.swing.angle = t.acc;
}
/** The pointer lets go: the piece settles in the orientation it was going to. */
export function endSpin(t: Spin) {
  const { live } = t;
  if (!live) return;
  const moving = performance.now() - (t.at ?? 0) < FLICK.still ? (t.speed ?? 0) * FLICK.ms : 0;
  const left = t.acc - live.made + Math.max(-FLICK.most, Math.min(FLICK.most, moving)), sign = Math.sign(left);
  const next = nextTurn(live.piece, live.axis, sign);
  if (Math.abs(left) >= next * (sign === Math.sign(t.acc) ? LET.on : LET.back)) makeTurn(live, sign, next);
  live.swing.angle = live.made;
  live.swing.held = false;
  t.live = undefined;
}

/** Turns the piece round the view axis with the pointer. */
export function turnBy(t: Spin, piece: Piece, ang: number) {
  let d = ang - t.ang;
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  t.ang = ang;
  // screen y goes down, so a positive angle is clockwise for the player: round the axis going away
  spin(t, piece, d, gridAxes().fwd);
}
/** Turns the piece with the pointer along its rail. */
export function turnAlong(t: Spin, piece: Piece, x: number, y: number) {
  const { rail } = t;
  if (!rail) return;
  const px = rail.v.x * (x - rail.x) + rail.v.y * (y - rail.y);
  rail.x = x; rail.y = y;
  spin(t, piece, ((px / LINE_PX) * Math.PI) / 2, rail.axis);
}

/** How far the piece held by the edge turns as the pointer goes from (x0, y0) to (x, y). */
function edgeAngle(d: EdgeDrag, o: GestureOption, x0: number, y0: number, x: number, y: number) {
  const dx = x - x0, dy = y - y0, r = zoneRadius(), toward = camAxes().f.toArray().reduce((s, v, i) => s + v * o.axis[i], 0);
  if (Math.abs(toward) > WHEEL) {
    // round the middle, as a hand on a wheel; off the circle as on its rim
    const mx = (x0 + x) / 2 - d.centre.x, my = (y0 + y) / 2 - d.centre.y, l = Math.hypot(mx, my) || 1;
    return (Math.sign(toward) * (mx * dy - my * dx)) / l / Math.min(r, Math.max(r * 0.35, l));
  }
  // as a hand on a ball: the near side goes with the pointer. v is the way of its first 15 degrees,
  // on a ball a little larger than the circle the piece is held by
  const l = len2(o.v) || 1;
  return (o.v.x * dx + o.v.y * dy) / l / Math.max(l / (Math.PI / 12) / BALL, r * 0.6);
}
/** Turns the piece held by the edge along with the pointer. */
export function turnTo(d: EdgeDrag, x: number, y: number) {
  const dx = x - d.x0, dy = y - d.y0, far = Math.hypot(dx, dy) * settings.sens;
  if (!d.live || (!d.live.spin.live?.made && far < CHOOSE)) {
    // still to choose, or near enough to where it was taken to go another way
    const best = far < (d.live ? START * 0.7 : START) ? null : closest(d.options, dx, dy);
    if (d.live && (!best || best.o !== d.live.o)) { dropTurn(d); drawTurnGuide(d.options); }
    if (!best) return;
    d.live ??= { o: best.o, spin: { ang: 0, acc: 0 }, lx: d.x0, ly: d.y0 };
    d.done = true;
  }
  const { o, spin: t, lx, ly } = d.live;
  spin(t, d.piece, edgeAngle(d, o, lx, ly, x, y), o.axis, 0);
  d.live.lx = x; d.live.ly = y;
  const made = t.live?.made ?? 0;
  drawTurnGuide([o], made ? { o, sign: Math.sign(made) } : null);
}
/** Back as it was: another axis is chosen. */
function dropTurn(d: EdgeDrag) {
  const live = d.live?.spin.live;
  if (live) { live.swing.angle = 0; live.swing.held = false; }
  d.live = undefined;
}
/** The pointer lets the piece held by the edge go. */
export function endTurn(d: EdgeDrag) {
  if (d.live) endSpin(d.live.spin);
  d.live = undefined;
}

provide({ endSpin, turnBy });
