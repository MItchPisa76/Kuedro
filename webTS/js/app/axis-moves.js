// «SketchUp» (settings, `controls`): the piece in hand moves along one axis of the grid at a time. With a mouse it
// follows the pointer with no button held, and every click passes to the next axis; after the last one the piece is
// still, and a click on its ring makes it turn, round one axis at a time in the same way (or the space bar, at any time).
// A click of the right button, Esc or «Fatto» let it go. With a finger: a drag on the piece moves or turns it, a tap is
// a click. The presses are of drag.ts and canvas-pointer.ts; here are the axis in hand, the piece that follows the free
// mouse, and the lines.
import * as THREE from "../../vendor/three.module.min.js?v=57453f2d0b";
import { find } from "../dom.js?v=57453f2d0b";
import { t } from "./language.js?v=57453f2d0b";
import { game, isLocked } from "./current-game.js?v=57453f2d0b";
import { canvas, toScreen } from "./scene.js?v=57453f2d0b";
import { viewOf } from "./views.js?v=57453f2d0b";
import { axisByAxis } from "./controls.js?v=57453f2d0b";
import { select } from "./selection.js?v=57453f2d0b";
import { camAxes, turnsOf } from "./moves.js?v=57453f2d0b";
import { menuOpen } from "./keyboard.js?v=57453f2d0b";
import { hitPiece, letGo, pieceOfHit } from "./canvas-pointer.js?v=57453f2d0b";
import { AXES3, axisOption, centreOf, len2, zoneRadius } from "./gesture-options.js?v=57453f2d0b";
import { SVGNS } from "./arrows.js?v=57453f2d0b";
import { dragTo, endSpin, grabZone, newMove, turnAlong } from "./drag.js?v=57453f2d0b";
import { state } from "./state.js?v=57453f2d0b";
import { later, provide } from "./links.js?v=57453f2d0b";
const [X, UP, Z] = AXES3;
/** The two axes of the floor, first the one that goes across the screen. */
function floorAxes() {
    const { r } = camAxes();
    return Math.abs(r.x) >= Math.abs(r.z) ? [X, Z] : [Z, X];
}
// ---- the axis in hand
/**
 * The piece in hand: moving or turning, the axes in the order the clicks give them (as seen when it began) and
 * the one now. After the last one (at = how many they are) the piece is still.
 */
let hand = null;
const begin = (piece, what) => (hand = { piece, what, axes: what === "move" ? [...floorAxes(), UP] : turnAxes(piece), at: 0 });
/** Round the upright axis, the one across, the one away: only those with a turn of some use, if there are any. */
function turnAxes(piece) {
    const axes = [UP, ...floorAxes()], turns = turnsOf(piece);
    const useful = axes.filter((a) => turns(a) || turns(a.map((v) => -v)));
    return useful.length ? useful : axes;
}
const handOf = (piece) => (hand?.piece === piece ? hand : begin(piece, "move"));
export const axisInHand = (piece) => { const h = handOf(piece); return h.axes[h.at] ?? null; };
/** What the free mouse does to the piece in hand; null out of «SketchUp» or with no piece. */
export function axisMode() {
    const p = state.selected;
    if (!axisByAxis() || !p?.onBoard)
        return null;
    return axisInHand(p) ? handOf(p).what : "still";
}
/**
 * A click with a piece in hand: the next axis, and after the last one the piece stays still. Then the click
 * chooses: in the middle of the piece it moves again, on its ring it turns, off it is let go.
 */
export function axisClick(x, y) {
    const p = state.selected;
    if (!p)
        return;
    if (axisMode() !== "still") {
        handOf(p).at++;
        return;
    }
    const hit = hitPiece(x, y), over = hit && pieceOfHit(hit), z = grabZone(p, x, y);
    if (over === p || Math.hypot(x - z.c.x, y - z.c.y) <= z.r)
        begin(p, z.edge ? "turn" : "move");
    else if (over)
        select(over); // says to let the first go
    else
        letGo();
}
// ---- the piece follows the free mouse
/** A turn round the axis in hand, from the pointer at (x, y): it goes the way the near side of the piece does. */
export function newTurn(piece, x, y) {
    const axis = axisInHand(piece), { r, u, f } = camAxes(), A = new THREE.Vector3(...axis);
    const way = A.clone().cross(f.clone().negate()), v = { x: way.dot(r), y: -way.dot(u) }, l = len2(v);
    // seen from its end, to the right is clockwise
    return { ang: 0, acc: 0, rail: { axis, x, y, v: l > 0.4 ? { x: v.x / l, y: v.y / l } : { x: Math.sign(A.dot(f)) || 1, y: 0 } } };
}
let follow = null;
/** The piece settles as it is in the game; the mouse takes it again from wherever it goes next. */
function stopFollow() {
    if (!follow)
        return;
    viewOf(follow.piece).slide.set(0, 0, 0);
    if (follow.turn)
        endSpin(follow.turn);
    follow = null;
}
const canFollow = (p) => !!p && !isLocked(p) && !!axisMode() && axisMode() !== "still" && !viewOf(p).flying && !state.drag && !game.solved && !menuOpen();
canvas.addEventListener("pointermove", (e) => {
    const piece = state.selected;
    if (e.buttons || e.pointerType === "touch" || !canFollow(piece)) {
        stopFollow();
        return;
    }
    if (follow?.piece !== piece) {
        stopFollow();
        if (axisMode() === "turn")
            follow = { piece, turn: newTurn(piece, e.clientX, e.clientY) };
        // near: on its way to a button the mouse must not throw the piece out
        else
            follow = { piece, move: Object.assign(newMove(e.pointerId, piece, e.clientX, e.clientY, "axis"), { near: true }) };
        later.history.begin(); // all the way up to the next click or key is one move for «Annulla»
    }
    if (follow.move)
        dragTo(follow.move, e.clientX, e.clientY);
    if (follow.turn)
        turnAlong(follow.turn, piece, e.clientX, e.clientY);
});
canvas.addEventListener("pointerleave", stopFollow);
// a press or a key does something of its own: before it, what was done so far ends (for a press undo.ts sees to it)
window.addEventListener("pointerdown", stopFollow, true);
window.addEventListener("keydown", (e) => {
    if (follow) {
        stopFollow();
        later.history.end();
    }
    // the space bar: from moving to turning and back, without going through the other axes
    const p = state.selected;
    if (e.key !== " " || e.repeat || !p || !axisMode() || state.drag || menuOpen() || (e.target instanceof Element && e.target.closest("button, a, input, select, textarea")))
        return;
    begin(p, handOf(p).what === "move" ? "turn" : "move");
    e.preventDefault();
}, true);
// ---- the lines
const lines = document.createElementNS(SVGNS, "svg");
lines.id = "axisLines";
lines.innerHTML = ["x", "y", "z"].map((a) => `<g data-axis="${a}"><path/><text></text></g>`).join("");
document.body.appendChild(lines);
const lineOf = AXES3.map((_, i) => lines.children[i]);
const nameOf = (axis) => (axis === UP ? t("su e giù") : axis === floorAxes()[0] ? t("destra e sinistra") : t("avanti e indietro"));
const turnName = (axis) => (axis === UP ? t("volta") : axis === floorAxes()[0] ? t("inclina") : t("gira"));
const REACH = { now: 1.25, other: 0.6, turn: 1.1 }; // how long the lines are from the piece's middle, in circle radii
/** Writes a line's words at (x, y), inside the window. */
function say(line, words, x, y) {
    const text = line.children[1];
    text.setAttribute("x", String(Math.min(window.innerWidth - 70, Math.max(70, x))));
    text.setAttribute("y", String(Math.max(20, y)));
    if (text.textContent !== words)
        text.textContent = words;
}
/** The circle round the axis through the piece's middle, as seen, with an arrow each way on the near side. */
function circleOf(piece, axis) {
    const c = centreOf(piece), at = toScreen(c), { r, f } = camAxes(), A = new THREE.Vector3(...axis);
    const edge = toScreen(c.clone().add(r)), px = Math.hypot(edge.x - at.x, edge.y - at.y); // pixels of one world unit
    // its nearest point; seen from the end of the axis they are all as near: the lowest one
    const near = f.clone().negate().projectOnPlane(A);
    if (near.length() < 0.4)
        near.copy(camAxes().u).negate().projectOnPlane(A);
    near.setLength((zoneRadius() * REACH.turn) / px);
    const point = (deg) => toScreen(near.clone().applyAxisAngle(A, THREE.MathUtils.degToRad(deg)).add(c));
    const head = (deg) => {
        const tip = point(deg), back = point(deg - Math.sign(deg) * 9), dx = tip.x - back.x, dy = tip.y - back.y;
        return `M${tip.x},${tip.y} L${back.x - dy * 0.5},${back.y + dx * 0.5} L${back.x + dy * 0.5},${back.y - dx * 0.5} Z`;
    };
    // drawn there and back, so that it has no inside to fill
    const pts = Array.from({ length: 61 }, (_, k) => point(k * 6));
    return `M${[...pts, ...pts.slice().reverse()].map((q) => q.x.toFixed(1) + "," + q.y.toFixed(1)).join(" L")} ${head(40)} ${head(-40)}`;
}
/** What the line of the axis in hand says, if it shows. */
export const axisShown = () => (lines.classList.contains("on") ? find(lines, ".now text").textContent : null);
/** Every frame: the axes through the piece in hand, the one it moves along in full. */
export function axisFrame() {
    const p = state.selected;
    if (!p)
        hand = null;
    if (follow && (follow.piece !== p || !canFollow(p)))
        stopFollow();
    const on = axisByAxis() && !!p && p.onBoard && !viewOf(p).flying && axisMode() !== "still" && !menuOpen()
        && (!state.drag || (state.drag.kind === "move" && state.drag.offer === "axis") || (state.drag.kind === "rot" && !!state.drag.rail));
    lines.classList.toggle("on", on);
    document.body.classList.toggle("axisstill", axisMode() === "still");
    if (!on)
        return;
    const c = toScreen(centreOf(p)), now = axisInHand(p), turning = axisMode() === "turn";
    AXES3.forEach((axis, i) => {
        if (turning) {
            // the circle it turns on, round the axis; the others stay out
            lineOf[i].classList.toggle("now", axis === now);
            lineOf[i].children[0].setAttribute("d", axis === now ? circleOf(p, axis) : "");
            if (axis === now)
                say(lineOf[i], turnName(axis), c.x, c.y - zoneRadius() * REACH.turn - 14);
            return;
        }
        const { v } = axisOption(p, axis), l = len2(v) || 1, r = zoneRadius() * (axis === now ? REACH.now : REACH.other);
        const ux = v.x / l, uy = v.y / l, h = axis === now ? 13 : 7;
        const tip = (s) => {
            const x = c.x + s * ux * r, y = c.y + s * uy * r, bx = x - s * ux * h, by = y - s * uy * h;
            return `M${bx},${by} L${bx - uy * h * 0.5},${by + ux * h * 0.5} L${x},${y} L${bx + uy * h * 0.5},${by - ux * h * 0.5} Z`;
        };
        const path = lineOf[i].children[0];
        lineOf[i].classList.toggle("now", axis === now);
        path.setAttribute("d", `M${c.x - ux * (r - h)},${c.y - uy * (r - h)} L${c.x + ux * (r - h)},${c.y + uy * (r - h)} ${tip(1)} ${tip(-1)}`);
        if (axis !== now)
            return;
        // the words at the end that is higher on the screen
        const s = uy > 0 ? -1 : 1;
        say(lineOf[i], nameOf(axis), c.x + s * ux * (r + 12), c.y + s * uy * (r + 12) - 8);
    });
}
provide({ axisClick, axisInHand, axisMode, newTurn });
