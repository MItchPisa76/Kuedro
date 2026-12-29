// Where a visitor (visitor.ts) can put itself: beside a piece, with the paw on it, and in a corner to rest.
import * as THREE from "../../vendor/three.module.min.js?v=fea20e4c59";
import { VISITOR } from "../visitor.js?v=fea20e4c59";
import { S, game } from "./current-game.js?v=fea20e4c59";
import { boardSize, cellToWorld, toScreen } from "./scene.js?v=fea20e4c59";
import { freeArea, orbit } from "./camera.js?v=fea20e4c59";
/** The floor, in the world: the y of a Spot starts there. */
export const FLOOR = -boardSize.y / 2;
/** How much of a visitor that stands there is off the free part of the screen (px). */
function offScreen([x, y, z], size) {
    const area = freeArea(), at = new THREE.Vector3(x, y + FLOOR, z), right = new THREE.Vector3(Math.cos(orbit.theta), 0, -Math.sin(orbit.theta)).multiplyScalar(size * 0.45);
    return [right, right.clone().negate(), new THREE.Vector3(0, size, 0), new THREE.Vector3()].map((d) => toScreen(at.clone().add(d)))
        .reduce((s, q) => s + Math.max(0, area.left - q.x, q.x - area.right) + Math.max(0, area.top - q.y, q.y - area.bottom), 0);
}
/** How far behind the middle of the figure it is, seen from the player (cells). */
const behind = ([x, , z]) => Math.max(0, -(x * Math.sin(orbit.theta) + z * Math.cos(orbit.theta))) / S;
const cubesOf = (p) => p.worldCells().map((c) => { const { x, y, z } = cellToWorld(c); return { piece: p, x, y: y - FLOOR, z }; });
/** How far apart two pieces are: from the middle of one to that of the other. */
export function apart(a, b) {
    const middle = (p) => p.worldCells().reduce((s, c) => s.add(cellToWorld(c)), new THREE.Vector3()).divideScalar(p.worldCells().length);
    return middle(a).distanceTo(middle(b));
}
/** How far the nearest cube of a piece is from a place, on the floor plan. */
export const gapTo = (p, [x, , z]) => Math.min(...cubesOf(p).map((c) => Math.hypot(c.x - x, c.z - z)));
/**
 * One of these pieces, as it comes, and the best place to hit it from: on the floor or on the other pieces, at the
 * length of the paw, with nothing in between, in sight (not hidden by the figure). Null: no piece.
 */
export function reachOne(pieces, size, rng = Math.random) {
    const piece = pieces[Math.floor(rng() * pieces.length)];
    if (!piece)
        return null;
    const all = game.pieces.filter((p) => p.onBoard).flatMap(cubesOf), others = all.filter((c) => c.piece !== piece), paw = size * VISITOR.paw;
    let best = null, least = Infinity;
    for (const c of cubesOf(piece))
        for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2, x = c.x + paw * Math.cos(a), z = c.z + paw * Math.sin(a);
            // it stands on the highest cube under it
            const under = all.filter((o) => Math.hypot(o.x - x, o.z - z) < size * 0.2 + S / 2).sort((p, q) => q.y - p.y)[0];
            const at = [x, under ? under.y + S / 2 : 0, z], from = at[1] + size * 0.4;
            // the cubes of other pieces on the way of the paw
            const between = others.filter((o) => {
                const dx = x - c.x, dy = from - c.y, dz = z - c.z;
                const u = Math.min(1, Math.max(0, ((o.x - c.x) * dx + (o.y - c.y) * dy + (o.z - c.z) * dz) / (dx * dx + dy * dy + dz * dz)));
                return Math.hypot(c.x + dx * u - o.x, c.y + dy * u - o.y, c.z + dz * u - o.z) < S * 0.45;
            }).length;
            const far = Math.max(0, Math.abs(from - c.y) - size * 0.4) / S; // too high or too low for the paw
            const cost = far * 60 + between * 40 + (under?.piece === piece ? 25 : 0) + offScreen(at, size) * 0.5 + behind(at) * 20 * Math.max(0, 1 - at[1] / boardSize.y) + rng() * 5;
            if (cost < least) {
                least = cost;
                best = { piece, at, on: under?.piece ?? null, aim: [c.x, c.y, c.z] };
            }
        }
    return best;
}
/** A place on the floor near the figure to sit in: in sight, off the pieces, before the figure rather than behind it. */
export function nook(size) {
    const taken = game.pieces.filter((p) => p.onBoard).flatMap(cubesOf), half = Math.hypot(boardSize.x, boardSize.z) / 2;
    let best = [0, 0, 0], least = Infinity;
    for (let i = 0; i < 24; i++)
        for (const far of [0, 0.35, 0.6, 0.85, 1.1]) {
            const a = (i / 24) * Math.PI * 2, r = far * half + (far ? size * 0.5 : 0), at = [r * Math.cos(a), 0, r * Math.sin(a)];
            const on = taken.filter((w) => Math.hypot(w.x - at[0], w.z - at[2]) < size * 0.4 + S / 2).length;
            const cost = offScreen(at, size) * 2 + on * 60 + behind(at) * 15 + r / S;
            if (cost < least) {
                least = cost;
                best = at;
            }
        }
    return best;
}
