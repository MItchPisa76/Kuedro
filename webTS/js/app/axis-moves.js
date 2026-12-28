import { find } from "../dom.js?v=06405a352e";
import { t } from "./language.js?v=06405a352e";
import { game, isLocked } from "./current-game.js?v=06405a352e";
import { canvas, toScreen } from "./scene.js?v=06405a352e";
import { viewOf } from "./views.js?v=06405a352e";
import { axisByAxis } from "./controls.js?v=06405a352e";
import { camAxes } from "./moves.js?v=06405a352e";
import { menuOpen } from "./keyboard.js?v=06405a352e";
import { AXES3, axisOption, centreOf, len2, zoneRadius } from "./gesture-options.js?v=06405a352e";
import { SVGNS } from "./arrows.js?v=06405a352e";
import { dragTo, newMove } from "./drag.js?v=06405a352e";
import { state } from "./state.js?v=06405a352e";
import { later, provide } from "./links.js?v=06405a352e";
const [X, UP, Z] = AXES3;
/** The two axes of the floor, first the one that goes across the screen. */
function floorAxes() {
    const { r } = camAxes();
    return Math.abs(r.x) >= Math.abs(r.z) ? [X, Z] : [Z, X];
}
// ---- the axis in hand
/** The piece in hand, the axes in the order the clicks give them (as seen when it was taken) and the one now. */
let hand = null;
const handOf = (piece) => (hand?.piece === piece ? hand : (hand = { piece, axes: [...floorAxes(), UP], at: 0 }));
export const axisInHand = (piece) => { const h = handOf(piece); return h.axes[h.at]; };
/** A click: across, away and near, up and down, and again. */
export function nextAxis() {
    if (!state.selected)
        return;
    const h = handOf(state.selected);
    h.at = (h.at + 1) % h.axes.length;
}
// ---- the piece follows the free mouse
let follow = null;
/** The piece settles in its cell; the mouse takes it again from wherever it moves next. */
function stopFollow() {
    if (!follow)
        return;
    viewOf(follow.piece).slide.set(0, 0, 0);
    follow = null;
}
const canFollow = (p) => axisByAxis() && !!p && p.onBoard && !isLocked(p) && !viewOf(p).flying && !state.drag && !game.solved && !menuOpen();
canvas.addEventListener("pointermove", (e) => {
    const piece = state.selected;
    if (e.buttons || e.pointerType === "touch" || !canFollow(piece)) {
        stopFollow();
        return;
    }
    if (follow?.piece !== piece) {
        stopFollow();
        follow = newMove(e.pointerId, piece, e.clientX, e.clientY, "axis");
        follow.near = true; // on its way to a button the mouse must not throw the piece out
        later.history.begin(); // all the way up to the next click or key is one move for «Annulla»
    }
    dragTo(follow, e.clientX, e.clientY);
});
canvas.addEventListener("pointerleave", stopFollow);
// a press or a key does something of its own: before it, what was done so far ends (for a press undo.ts sees to it)
window.addEventListener("pointerdown", stopFollow, true);
window.addEventListener("keydown", () => { if (follow) {
    stopFollow();
    later.history.end();
} }, true);
// ---- the lines
const lines = document.createElementNS(SVGNS, "svg");
lines.id = "axisLines";
lines.innerHTML = ["x", "y", "z"].map((a) => `<g data-axis="${a}"><path/><text></text></g>`).join("");
document.body.appendChild(lines);
const lineOf = AXES3.map((_, i) => lines.children[i]);
const nameOf = (axis) => (axis === UP ? t("su e giù") : axis === floorAxes()[0] ? t("destra e sinistra") : t("avanti e indietro"));
const REACH = { now: 1.25, other: 0.6 }; // how long the lines are from the piece's middle, in circle radii
/** What the line of the axis in hand says, if it shows. */
export const axisShown = () => (lines.classList.contains("on") ? find(lines, ".now text").textContent : null);
/** Every frame: the axes through the piece in hand, the one it moves along in full. */
export function axisFrame() {
    const p = state.selected;
    if (!p)
        hand = null;
    if (follow && (follow.piece !== p || !canFollow(p)))
        stopFollow();
    const on = axisByAxis() && !!p && p.onBoard && !viewOf(p).flying && (!state.drag || (state.drag.kind === "move" && state.drag.offer === "axis")) && !menuOpen();
    lines.classList.toggle("on", on);
    if (!on)
        return;
    const c = toScreen(centreOf(p)), now = axisInHand(p);
    AXES3.forEach((axis, i) => {
        const { v } = axisOption(p, axis), l = len2(v) || 1, r = zoneRadius() * (axis === now ? REACH.now : REACH.other);
        const ux = v.x / l, uy = v.y / l, h = axis === now ? 13 : 7;
        const tip = (s) => {
            const x = c.x + s * ux * r, y = c.y + s * uy * r, bx = x - s * ux * h, by = y - s * uy * h;
            return `M${bx},${by} L${bx - uy * h * 0.5},${by + ux * h * 0.5} L${x},${y} L${bx + uy * h * 0.5},${by - ux * h * 0.5} Z`;
        };
        const [path, text] = lineOf[i].children;
        lineOf[i].classList.toggle("now", axis === now);
        path.setAttribute("d", `M${c.x - ux * (r - h)},${c.y - uy * (r - h)} L${c.x + ux * (r - h)},${c.y + uy * (r - h)} ${tip(1)} ${tip(-1)}`);
        if (axis !== now)
            return;
        // the words at the end that is higher on the screen
        const s = uy > 0 ? -1 : 1;
        text.setAttribute("x", String(Math.min(window.innerWidth - 70, Math.max(70, c.x + s * ux * (r + 12)))));
        text.setAttribute("y", String(c.y + s * uy * (r + 12) - 8));
        if (text.textContent !== nameOf(axis))
            text.textContent = nameOf(axis);
    });
}
provide({ axisInHand, nextAxis });
