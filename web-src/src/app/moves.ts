// Moves and turns from the buttons.
import * as THREE from "../../vendor/three.module.min.js";
import { usefulTurns, type Cell, type Piece } from "../game.js";
import { $ } from "../dom.js";
import { settings } from "./settings.js";
import { game } from "./current-game.js";
import { ui } from "./ui.js";
import { camera } from "./scene.js";
import { orbit, orbitHome } from "./camera.js";
import { stopParty } from "./party.js";
import { viewOf } from "./views.js";
import { select, setJollyPanel } from "./selection.js";
import { state } from "./state.js";
import { later } from "./links.js";

export const tmpV = new THREE.Vector3();
export function camAxes() {
  const r = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const u = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const f = camera.getWorldDirection(new THREE.Vector3());
  return { r, u, f };
}
const dominant = (v: THREE.Vector3, exclude: number) => {
  let best = -1, bv = -1;
  for (let i = 0; i < 3; i++) {
    if (i === exclude) continue;
    const a = Math.abs(v.getComponent(i));
    if (a > bv) { bv = a; best = i; }
  }
  return best;
};
const unit = (i: number, v: THREE.Vector3): Cell => { const o = [0, 0, 0]; o[i] = v.getComponent(i) >= 0 ? 1 : -1; return o; };

/** Grid axes closest to the screen's right, up and forward; never the same axis twice. */
export function gridAxes() {
  const { r, u, f } = camAxes();
  const ri = dominant(r, -1);
  const ui2 = dominant(u, ri);
  const fi = 3 - ri - ui2;
  return { right: unit(ri, r), up: unit(ui2, u), fwd: unit(fi, f) };
}
const neg = (a: Cell) => a.map((v) => -v);

/** The moves of the buttons (data-move) and of the keys, on the screen. */
export type MoveKind = "left" | "right" | "up" | "down" | "away" | "near";
/** The turns of the buttons (data-rot) and of the keys, on the screen. */
export type RotKind = "spinL" | "spinR" | "tiltUp" | "tiltDown" | "turnL" | "turnR";
export function doMove(kind: MoveKind) {
  if (!state.selected) return;
  const a = gridAxes();
  const map: Record<MoveKind, Cell> = { left: neg(a.right), right: a.right, up: a.up, down: neg(a.up), away: a.fwd, near: neg(a.fwd) };
  later.moveOne(state.selected, map[kind]);
}
export function doRotate(kind: RotKind) {
  if (!state.selected) return;
  const a = gridAxes();
  // Right-handed: +90 around an axis is counter-clockwise seen from its tip.
  const map: Record<RotKind, Cell> = {
    spinL: neg(a.fwd), spinR: a.fwd, // around the view direction
    tiltUp: neg(a.right), tiltDown: a.right, // the face toward you goes up / down
    turnL: neg(a.up), turnR: a.up, // the face toward you goes left / right
  };
  turnPiece(state.selected, map[kind], turnsOf(state.selected)(map[kind]));
}
/**
 * How many quarter turns a turn of the piece makes around each axis, never none. Always 1, unless
 * «Salta le rotazioni inutili» is on: then the orientations the puzzle has no use for are skipped.
 */
export function turnsOf(piece: Piece): (axis: Cell) => number {
  if (!settings.skipTurns) return () => 1;
  // asked at every move of the pointer: worked out once for each way the piece stands
  const key = `${piece.name}:${piece.formIndex}:${piece.rot}`;
  if (lastTurns?.key !== key) lastTurns = { key, turns: usefulTurns(game, piece) };
  return lastTurns.turns;
}
let lastTurns: { key: string; turns: (axis: Cell) => number } | null = null;
/** Turns the piece. */
export function turnPiece(piece: Piece, axis: Cell, quarters: number) {
  viewOf(piece).swing(axis, (quarters * Math.PI) / 2);
  game.rotate(piece, axis, quarters);
}

/** Press-and-hold repeat for move keys. */
function holdRepeat(el: HTMLElement, fn: () => void) {
  let t1: ReturnType<typeof setTimeout> | undefined, t2: ReturnType<typeof setInterval> | undefined;
  const stop = () => { clearTimeout(t1); clearInterval(t2); el.classList.remove("pressed"); };
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    el.classList.add("pressed");
    fn();
    t1 = setTimeout(() => (t2 = setInterval(fn, 170)), 380);
  });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, stop);
}
document.querySelectorAll<HTMLElement>("[data-move]").forEach((b) => holdRepeat(b, () => doMove(b.dataset.move as MoveKind)));
document.querySelectorAll<HTMLElement>("[data-rot]").forEach((b) => b.addEventListener("click", () => doRotate(b.dataset.rot as RotKind)));

$<HTMLButtonElement>("toTray").addEventListener("click", () => { if (state.selected) { game.toTray(state.selected); select(null); } });
$<HTMLButtonElement>("done").addEventListener("click", () => select(null));
$<HTMLButtonElement>("jollyForms").addEventListener("click", () => setJollyPanel(ui.jollyPanel.classList.contains("hidden")));
$<HTMLButtonElement>("jollyClose").addEventListener("click", () => setJollyPanel(false));
// closed, the finished figure stays on the board to be looked at; it shows again when solved anew
// (and the party ends: the figure stands still, in its own colours, to be looked at)
$<HTMLButtonElement>("solvedClose").addEventListener("click", () => { state.solvedClosed = true; ui.solved.classList.add("hidden"); stopParty(); });
holdRepeat($<HTMLButtonElement>("zoomIn"), () => (orbit.zoom *= 0.92));
holdRepeat($<HTMLButtonElement>("zoomOut"), () => (orbit.zoom *= 1.08));
$<HTMLButtonElement>("viewReset").addEventListener("click", () => { orbit.theta = orbitHome.theta; orbit.phi = orbitHome.phi; orbit.zoom = 1; });
