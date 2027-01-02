// The piece that moves with the pointer: the point it is held by stays under it. It goes along the grid axis the drag
// sets out on, and when the drag bends or goes askew along a second one too, so that it keeps up wherever the pointer
// goes (setting oneAxis: never the second). The axes do not change for the whole press: back where it was taken, the
// piece is back in its place.
import * as THREE from "../../vendor/three.module.min.js?v=3920629638";
import { settings } from "./settings.js?v=3920629638";
import { D, S, game } from "./current-game.js?v=3920629638";
import { viewOf } from "./views.js?v=3920629638";
import { gridAxes } from "./moves.js?v=3920629638";
import { axisOption, centreOf, closest, len2, moveOptions, screenStep } from "./gesture-options.js?v=3920629638";
import { drawMoveGuide } from "./arrows.js?v=3920629638";
import { later } from "./links.js?v=3920629638";
const START = 8; // pixels of the pointer before the axis is chosen
const STEP_MIN = 22; // the least the pointer goes for one cell, or an axis seen almost end on would run at a touch
const STEP_AT = 0.6; // the share of a cell from which the game takes the step: over a half, so that it does not flicker
const BEND = { cells: 0.75, px: 30 }; // how far off the first axis the pointer goes before the second is taken
export const insideBox = (piece) => piece.worldCells().some((c) => c.every((v, i) => v >= 0 && v < D[i]));
/** How many steps the piece is out of the box: 0 if any cell is in it, 1 right next to it, and so on. */
export const outBy = (piece) => Math.min(...piece.worldCells().map((c) => Math.max(...c.map((v, i) => (v < 0 ? -v : v >= D[i] ? v - D[i] + 1 : 0)))));
export const FAR_OUT = 4; // out of the box (1) and then 3 more steps away
/** Would this step take it so far out of the box that it goes back to the tray? */
export function tooFar(piece, axis) {
    const now = outBy(piece), at = piece.pos;
    piece.pos = at.map((v, i) => v + axis[i]);
    const then = outBy(piece);
    piece.pos = at;
    return then >= FAR_OUT && then > now;
}
/** A piece about to follow the pointer from (x, y), held by this point of the world (its middle). */
export function newMove(id, piece, x, y, offer, point = centreOf(piece)) {
    const held = point.clone().sub(viewOf(piece).group.position);
    return { id, piece, kind: "move", offer, held, ax: x, ay: y, axes: offer === "axis" ? [later.axisInHand(piece)] : [] };
}
/** The moves on offer now. */
export function dragMoves(d) {
    if (d.offer === "all")
        return moveOptions(d.piece, d.held);
    return [axisOption(d.piece, d.offer === "axis" ? d.axes[0] : gridAxes().fwd, d.held)];
}
/** Their arrows; the axis in hand of «SketchUp» has its own lines (axis-moves.ts). */
export function showMoves(d, options, chosen = null) {
    if (d.offer !== "axis")
        drawMoveGuide(d.piece, options, chosen);
}
/** How the pointer goes for one cell along an axis, from where the piece is now. */
function wayOf(d, axis) {
    const v = screenStep(d.piece, axis, d.held), o = d.offer === "all" ? { v, len: len2(v) } : axisOption(d.piece, axis, d.held);
    const k = Math.max(o.len, STEP_MIN) / settings.sens / (len2(o.v) || 1);
    return { x: o.v.x * k, y: o.v.y * k };
}
/** How many cells along each axis bring the piece to the pointer, (dx, dy) away. */
function cellsTo(ways, dx, dy) {
    const [v, w] = ways;
    if (!w)
        return [(v.x * dx + v.y * dy) / (v.x * v.x + v.y * v.y)];
    const det = v.x * w.y - v.y * w.x;
    return [(dx * w.y - dy * w.x) / det, (v.x * dy - v.y * dx) / det];
}
/** The second axis, once the pointer is well off the first: of the others on offer the one that goes that way. */
function bend(d, way, cells, dx, dy) {
    if (d.offer !== "all" || settings.oneAxis)
        return null;
    const off = { x: dx - way.x * cells, y: dy - way.y * cells };
    if (len2(off) * settings.sens < BEND.px)
        return null;
    const others = moveOptions(d.piece, d.held).filter((o) => o.axis.join() !== d.axes[0].join());
    const axis = closest(others, off.x, off.y)?.o.axis;
    return axis && Math.abs(cellsTo([way, wayOf(d, axis)], dx, dy)[1]) >= BEND.cells ? axis : null;
}
/** Follows the pointer: whole cells in the game, and what is left over on the screen only. */
export function dragTo(d, x, y) {
    const { piece } = d, { slide } = viewOf(piece);
    for (let n = 0; n < 40; n++) {
        const dx = x - d.ax, dy = y - d.ay;
        let axes = d.axes;
        if (!axes.length) {
            const first = Math.hypot(dx, dy) >= START ? closest(dragMoves(d), dx, dy) : null;
            if (!first) {
                slide.set(0, 0, 0);
                return;
            }
            axes = [first.o.axis]; // not for good before the first step
        }
        const ways = axes.map((a) => wayOf(d, a)), cells = cellsTo(ways, dx, dy);
        if (d.axes.length === 1) {
            const second = bend(d, ways[0], cells[0], dx, dy);
            if (second) {
                d.axes = [d.axes[0], second];
                continue;
            }
        }
        // the axis with the longest way to go takes its step first
        const i = cells.length > 1 && Math.abs(cells[1]) > Math.abs(cells[0]) ? 1 : 0, sign = Math.sign(cells[i]) || 1;
        const show = () => showMoves(d, d.axes.length ? d.axes.map((axis) => ({ axis, v: screenStep(piece, axis, d.held), len: 1 })) : dragMoves(d));
        const step = axes[i].map((v) => v * sign);
        const go = Math.abs(cells[i]) >= STEP_AT && !(d.near && tooFar(piece, step)) && game.move(piece, step);
        if (!go) {
            // where there is no going on it stays in its cell
            const stuck = Math.abs(cells[i]) >= STEP_AT;
            slide.set(0, 0, 0);
            if (!stuck)
                axes.forEach((a, k) => slide.add(new THREE.Vector3(...a).multiplyScalar(cells[k] * S)));
            show();
            return;
        }
        // back along the axis the way is the one of the cell it comes to: there and back is the same
        const way = sign > 0 ? ways[i] : wayOf(d, axes[i]);
        d.ax += way.x * sign;
        d.ay += way.y * sign;
        d.axes = axes;
        d.moved = true;
    }
}
