// Where a visitor (visitor.ts) can put itself: beside a piece, with the paw on it, and in a corner to rest.
import * as THREE from "../../vendor/three.module.min.js";
import { VISITOR, type Reach, type Spot } from "../visitor.js";
import type { Piece } from "../game.js";
import { S, game } from "./current-game.js";
import { boardSize, camera, cellToWorld, toScreen } from "./scene.js";
import { freeArea, orbit } from "./camera.js";

/** The floor, in the world: the y of a Spot starts there. */
export const FLOOR = -boardSize.y / 2;

/** How much of a visitor that stands there is off the free part of the screen (px). */
function offScreen([x, y, z]: Spot, size: number): number {
  const area = freeArea(), at = new THREE.Vector3(x, y + FLOOR, z), right = new THREE.Vector3(Math.cos(orbit.theta), 0, -Math.sin(orbit.theta)).multiplyScalar(size * 0.45);
  return [right, right.clone().negate(), new THREE.Vector3(0, size, 0), new THREE.Vector3()].map((d) => toScreen(at.clone().add(d)))
    .reduce((s, q) => s + Math.max(0, area.left - q.x, q.x - area.right) + Math.max(0, area.top - q.y, q.y - area.bottom), 0);
}
/** How far toward the player it is, from the middle of the figure. */
const front = ([x, , z]: Spot) => x * Math.sin(orbit.theta) + z * Math.cos(orbit.theta);
/** How far behind the middle of the figure it is, seen from the player (cells). */
const behind = (at: Spot) => Math.max(0, -front(at)) / S;
const cubesOf = (p: Piece) => p.worldCells().map((c) => { const { x, y, z } = cellToWorld(c); return { piece: p, x, y: y - FLOOR, z }; });

/** How far apart two pieces are: from the middle of one to that of the other. */
export function apart(a: Piece, b: Piece): number {
  const middle = (p: Piece) => p.worldCells().reduce((s, c) => s.add(cellToWorld(c)), new THREE.Vector3()).divideScalar(p.worldCells().length);
  return middle(a).distanceTo(middle(b));
}
/** How far the nearest cube of a piece is from a place, on the floor plan. */
export const gapTo = (p: Piece, [x, , z]: Spot) => Math.min(...cubesOf(p).map((c) => Math.hypot(c.x - x, c.z - z)));

/** The highest of these cubes under a visitor that stands there. */
const support = (cubes: ReturnType<typeof cubesOf>, x: number, z: number, size: number) => cubes.filter((o) => Math.hypot(o.x - x, o.z - z) < size * 0.2 + S / 2).sort((p, q) => q.y - p.y)[0];

/**
 * One of these pieces, as it comes, and the best place to hit it from: on the floor or on the other pieces, at the
 * length of the paw, with nothing in between, in sight (not hidden by the figure). Null: no piece.
 */
export function reachOne(pieces: Piece[], size: number, rng: () => number = Math.random): Reach | null {
  const piece = pieces[Math.floor(rng() * pieces.length)];
  if (!piece) return null;
  const all = game.pieces.filter((p) => p.onBoard).flatMap(cubesOf), others = all.filter((c) => c.piece !== piece), paw = size * VISITOR.paw;
  let best: Reach | null = null, least = Infinity;
  for (const c of cubesOf(piece)) for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, x = c.x + paw * Math.cos(a), z = c.z + paw * Math.sin(a);
    // it stands on the highest cube under it
    const under = support(all, x, z, size);
    const at: Spot = [x, under ? under.y + S / 2 : 0, z], from = at[1] + size * 0.4;
    // the cubes of other pieces on the way of the paw
    const between = others.filter((o) => {
      const dx = x - c.x, dy = from - c.y, dz = z - c.z;
      const u = Math.min(1, Math.max(0, ((o.x - c.x) * dx + (o.y - c.y) * dy + (o.z - c.z) * dz) / (dx * dx + dy * dy + dz * dz)));
      return Math.hypot(c.x + dx * u - o.x, c.y + dy * u - o.y, c.z + dz * u - o.z) < S * 0.45;
    }).length;
    const far = Math.max(0, Math.abs(from - c.y) - size * 0.4) / S; // too high or too low for the paw
    const cost = far * 60 + between * 40 + (under?.piece === piece ? 25 : 0) + offScreen(at, size) * 0.5 + behind(at) * 20 * Math.max(0, 1 - at[1] / boardSize.y) + rng() * 5;
    if (cost < least) { least = cost; best = { piece, at, on: under?.piece ?? null, aim: [c.x, c.y, c.z] }; }
  }
  return best;
}

/** A point of the screen on the floor; with the sky under it, far away on that side. */
export function onFloor(x: number, y: number): Spot {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1), camera);
  const { origin: o, direction: d } = ray.ray, far = orbit.dist * 3, t = d.y < 0 ? Math.min(far, (FLOOR - o.y) / d.y) : far;
  return [o.x + d.x * t, 0, o.z + d.z * t];
}
/** Where it lands when it leaps on a point, coming from a place: a little before it, on the floor or on the pieces. A point too far off is brought nearer. */
export function landing(point: Spot, from: Spot, size: number): { at: Spot; point: Spot } {
  const most = Math.hypot(boardSize.x, boardSize.z) / 2 + size * 1.5, far = Math.hypot(point[0], point[2]), k = far > most ? most / far : 1;
  const p: Spot = [point[0] * k, point[1], point[2] * k], dx = from[0] - p[0], dz = from[2] - p[2], long = Math.hypot(dx, dz) || 1, back = size * 0.4;
  const x = p[0] + (dx / long) * back, z = p[2] + (dz / long) * back, under = support(game.pieces.filter((q) => q.onBoard).flatMap(cubesOf), x, z, size);
  return { at: [x, under ? under.y + S / 2 : 0, z], point: p };
}
/** A place on the floor near the figure to sit in: in sight, off the pieces, before the figure rather than behind it; with `by`, a little way from that point and beyond it, to be seen in the face. */
export function nook(size: number, by: Spot | null = null): Spot {
  const taken = game.pieces.filter((p) => p.onBoard).flatMap(cubesOf), half = Math.hypot(boardSize.x, boardSize.z) / 2;
  let best: Spot = [0, 0, 0], least = Infinity;
  for (let i = 0; i < 24; i++) for (const far of [0, 0.35, 0.6, 0.85, 1.1]) {
    const a = (i / 24) * Math.PI * 2, r = far * half + (far ? size * 0.5 : 0), at: Spot = [r * Math.cos(a), 0, r * Math.sin(a)];
    const on = taken.filter((w) => Math.hypot(w.x - at[0], w.z - at[2]) < size * 0.4 + S / 2).length;
    const cost = offScreen(at, size) * 2 + on * 60 + behind(at) * 15 + (by ? Math.abs(Math.hypot(at[0] - by[0], at[2] - by[2]) - size * 1.4) * 12 + Math.max(0, front(at) - front(by)) * 15 : r) / S;
    if (cost < least) { least = cost; best = at; }
  }
  return best;
}
