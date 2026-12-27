// The cat that comes when the player makes no move for a while and throws the placed pieces about
// (setting `cat`; when and how: ../cat.ts, its body: ../cat-model.ts).
import * as THREE from "../../vendor/three.module.min.js";
import { CAT, STRIKE_AT, catPose, catPrey, fleePose, scatter, type CatPath, type CatPose } from "../cat.js";
import { createCat, type CatModel } from "../cat-model.js";
import type { Piece } from "../game.js";
import { settings } from "./settings.js";
import { S, game, isLocked } from "./current-game.js";
import { stillMQ, toast } from "./ui.js";
import { boardSize, camera, cellToWorld, scene } from "./scene.js";
import { orbit } from "./camera.js";
import { viewOf } from "./views.js";
import { parkScore } from "./selection.js";
import { clearHint } from "./hints.js";
import { menuOpen } from "./keyboard.js";
import { state } from "./state.js";

interface Visit {
  t: number;
  struck: boolean;
  /** sent away: from which pose, and how long ago */
  fled: { from: CatPose; t: number } | null;
  pose: CatPose;
  path: CatPath;
  /** where it lands, on the floor below, and the way it goes (world) */
  spot: THREE.Vector3;
  way: THREE.Vector3;
}
let model: CatModel | null = null; // made at its first visit
let visit: Visit | null = null;
let idle = 0, pressed = false;
let came = false; // since the player's last move: it comes once for each wait
let striking = false; // the change of the game going on is the cat's, not the player's

const prey = () => catPrey(game, (p) => isLocked(p) || p === state.selected);

/** The top of the highest piece it can hit, the nearest to the middle. */
function landing(pieces: Piece[]) {
  const tops = pieces.flatMap((p) => p.worldCells()).map((c) => cellToWorld(c));
  return tops.sort((a, b) => b.y - a.y || Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0].add(new THREE.Vector3(0, S / 2, 0));
}
/** The cat sets out, from a side of the screen as it is seen now. */
function come(pieces: Piece[]) {
  if (!model) { model = createCat(); scene.add(model.group); }
  const size = S * (0.6 + 0.33 * Math.max(...game.dims)), floor = -boardSize.y / 2, spot = landing(pieces), top = spot.y - floor;
  model.group.scale.setScalar(size);
  const side = Math.random() < 0.5 ? 1 : -1;
  const near = Math.hypot(boardSize.x, boardSize.z) / 2 + size * 0.6;
  // out of sight: half the width seen at the figure, and the cat's length
  const seen = orbit.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
  visit = {
    t: 0, struck: false, fled: null, pose: catPose(0, { far: 1, near: 1, top: 0 })!, path: { far: Math.max(seen * 1.3, near) + size * 1.5, near, top },
    spot: spot.setY(floor), way: new THREE.Vector3(Math.cos(orbit.theta) * side, 0, -Math.sin(orbit.theta) * side),
  };
}
function strike(v: Visit) {
  v.struck = striking = true;
  const hit = scatter(game, prey(), parkScore);
  striking = false;
  if (!hit.length) return;
  clearHint();
  for (const p of hit) if (p.onBoard) viewOf(p).toss();
  toast("Miao! Il gatto ha scombussolato i pezzi. Con ↶ tornano a posto.", 5000);
}
/** The player is back: a cat that has done nothing yet runs away. */
function shoo() {
  if (visit && !visit.struck && !visit.fled) visit.fled = { from: visit.pose, t: 0 };
}

function show(v: Visit, cat: CatModel, now: number) {
  const { x, y, turn, back } = v.pose;
  cat.group.visible = true;
  cat.group.position.copy(v.spot).addScaledVector(v.way, x);
  cat.group.position.y += y;
  // along its way, or partly turned to the player
  const yaw = Math.atan2(-v.way.z, v.way.x) + (back ? Math.PI : 0);
  const toCamera = Math.atan2(-camera.position.z, camera.position.x) - yaw;
  cat.group.rotation.y = yaw + Math.atan2(Math.sin(toCamera), Math.cos(toCamera)) * 0.6 * turn;
  cat.pose(v.pose, now / 1000);
}

let last = performance.now();
/** Every frame: counts the wait, and moves the cat when it is here. */
export function catFrame(now: number) {
  const dt = Math.min(0.25, Math.max(0, (now - last) / 1000)); // a page left in the background does not count
  last = now;
  if (visit) {
    if (menuOpen()) shoo();
    const next = visit.fled ? fleePose((visit.fled.t += dt), visit.fled.from, visit.path) : catPose((visit.t += dt), visit.path);
    if (!next) { visit = null; model!.group.visible = false; return; }
    visit.pose = next;
    if (!visit.fled && !visit.struck && visit.t >= STRIKE_AT) strike(visit);
    show(visit, model!, now);
    return;
  }
  if (!settings.cat || came || game.solved || menuOpen()) { idle = 0; return; }
  idle += dt;
  if (idle < settings.catAfter || pressed || state.drag || stillMQ.matches) return;
  const pieces = prey();
  if (!pieces.length) return;
  came = true;
  come(pieces);
}

game.onChange(() => {
  if (striking) return;
  idle = 0;
  came = false;
  shoo();
});
window.addEventListener("pointerdown", () => { pressed = true; shoo(); }, true);
for (const ev of ["pointerup", "pointercancel"]) window.addEventListener(ev, () => { pressed = false; }, true);

/** For the tests: what the cat is doing, and a wait already gone by. */
export const catNow = () => ({ here: !!visit, struck: !!visit?.struck, fled: !!visit?.fled, visible: !!model?.group.visible });
export const waited = (seconds: number) => { idle = seconds; };
