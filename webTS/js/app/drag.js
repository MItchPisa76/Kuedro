// The presses on a piece: what each one takes, and what it does when let go. How the piece follows the pointer meanwhile
// is in move-follow.ts and turn-follow.ts.
import * as THREE from "../../vendor/three.module.min.js?v=2577317689";
import { t } from "./language.js?v=2577317689";
import { settings } from "./settings.js?v=2577317689";
import { game, isLocked, pieceLabel } from "./current-game.js?v=2577317689";
import { toast } from "./ui.js?v=2577317689";
import { camera, canvas, toScreen } from "./scene.js?v=2577317689";
import { viewOf } from "./views.js?v=2577317689";
import { axisByAxis, gestures } from "./controls.js?v=2577317689";
import { select } from "./selection.js?v=2577317689";
import { doRotate } from "./moves.js?v=2577317689";
import { menuOpen } from "./keyboard.js?v=2577317689";
import { hitPiece, letGo, pieceOfHit, raycaster } from "./canvas-pointer.js?v=2577317689";
import { MIDDLE, centreOf, turnOptions, zoneRadius } from "./gesture-options.js?v=2577317689";
import { drawGuide, drawTurnGuide } from "./arrows.js?v=2577317689";
import { FAR_OUT, dragMoves, dragTo, insideBox, newMove, outBy, showMoves } from "./move-follow.js?v=2577317689";
import { endSpin, endTurn, turnAlong, turnBy, turnTo } from "./turn-follow.js?v=2577317689";
import { state } from "./state.js?v=2577317689";
import { later, provide } from "./links.js?v=2577317689";
/** Out of the box and then taken at least 3 steps further, or out of sight: back to the tray. */
function farOut(piece) {
    if (!piece.onBoard || insideBox(piece))
        return false;
    if (outBy(piece) >= FAR_OUT)
        return true;
    const c = toScreen(centreOf(piece));
    return c.x < 0 || c.y < 0 || c.x > window.innerWidth || c.y > window.innerHeight;
}
function backToTray(piece) {
    game.toTray(piece);
    if (state.selected === piece)
        select(null);
    toast(t("{piece}: lontano dalla scatola, torna nel vassoio.", { piece: pieceLabel(piece) }));
}
/** Buttons: one cell along an axis; a piece pushed out of the box altogether goes back to the tray. */
export function moveOne(piece, axis) {
    if (!game.move(piece, axis))
        return false;
    if (settings.outToTray && farOut(piece)) {
        backToTray(piece);
        return false;
    }
    return true;
}
/** The moves of a press now: Shift, only away / near; axis by axis, only the axis in hand (none, with the piece still: as ever). */
const offerOf = (e) => (axisByAxis() && later.axisMode() === "move" ? "axis" : e.shiftKey ? "depth" : "all");
function beginMove(id, piece, x, y, offer, point) {
    const d = newMove(id, piece, x, y, offer, point);
    state.drag = d;
    showMoves(d, dragMoves(d));
    document.body.classList.add("dragging");
    return d;
}
/** Where a piece's middle is on the screen (pixels). */
export function screenOf(piece) {
    return toScreen(centreOf(piece));
}
// a ring around the piece while it is being turned with the right button
const ring = document.createElement("div");
ring.className = "turnring hidden";
document.body.appendChild(ring);
function showRing(x, y, r) {
    ring.style.left = x - r + "px";
    ring.style.top = y - r + "px";
    ring.style.width = ring.style.height = 2 * r + "px";
    ring.classList.remove("hidden");
}
export function startGesture(e) {
    const hit = hitPiece(e.clientX, e.clientY);
    const held = state.selected;
    if (e.button === 2) {
        // axis by axis the right button is for the piece in hand, wherever the pointer went
        if (hit && !(held && axisByAxis()) && !select(pieceOfHit(hit)))
            return false;
        if (!state.selected || !state.selected.onBoard)
            return false;
        const c = screenOf(state.selected);
        state.drag = { id: e.pointerId, piece: state.selected, kind: "rot", cx: c.x, cy: c.y, ang: Math.atan2(e.clientY - c.y, e.clientX - c.x), acc: 0, sx: e.clientX, sy: e.clientY, taken: state.selected !== held };
        showRing(c.x, c.y, zoneRadius());
        return true;
    }
    if (e.button !== 0)
        return false;
    const piece = activePiece(e.clientX, e.clientY, hit);
    if (!piece)
        return false;
    if (state.selected !== piece && !select(piece))
        return false; // another piece is held: the drag turns the view
    // pressed on another piece inside the active one's circle: a drag takes the active one, a click the other
    const hitPieceNow = hit && pieceOfHit(hit);
    const other = hitPieceNow && hitPieceNow !== piece ? hitPieceNow : null;
    const point = hit && !other ? hit.point.clone() : pointNear(piece, e.clientX, e.clientY);
    const z = grabZone(piece, e.clientX, e.clientY);
    if (axisByAxis() && later.axisMode() === "turn") {
        // pressed anywhere on it, it turns round the axis in hand
        state.drag = { id: e.pointerId, piece, kind: "rot", cx: z.c.x, cy: z.c.y, ...later.newTurn(piece, e.clientX, e.clientY), sx: e.clientX, sy: e.clientY };
        return true;
    }
    const grabLocal = viewOf(piece).mesh.worldToLocal(point.clone());
    let d;
    if (z.edge && !e.shiftKey) {
        // taken by the edge: the drag turns it, round one axis per drag
        const options = turnOptions(piece, e.clientX, e.clientY);
        d = state.drag = { id: e.pointerId, piece, kind: "edge", x0: e.clientX, y0: e.clientY, centre: z.c, done: false, options, grabLocal, px: e.clientX, py: e.clientY };
        drawTurnGuide(options);
    }
    else {
        d = beginMove(e.pointerId, piece, e.clientX, e.clientY, offerOf(e), point);
        d.grabLocal = grabLocal;
    }
    d.other = other;
    d.off = !hit;
    d.taken = piece !== held;
    d.sx = e.clientX;
    d.sy = e.clientY;
    return true;
}
/** Is (x, y) inside the piece's rotation circle (the outer ring of its zones)? */
function inCircle(piece, x, y) {
    if (!piece || !piece.onBoard || isLocked(piece))
        return false;
    const z = grabZone(piece, x, y);
    return Math.hypot(x - z.c.x, y - z.c.y) <= z.r;
}
/**
 * The piece the mouse works on: the selected one (else the one under the cursor so far) stays active
 * as long as the cursor is inside its rotation circle, even off the piece or over another one; out of
 * the circle, the piece under the cursor. With a piece selected no other one answers until it is let go
 * (setting zonesOne): no zones, no hand on them.
 */
function activePiece(x, y, hit) {
    if (axisByAxis() && !state.selected)
        return hit ? pieceOfHit(hit) : null; // a click takes what is under it
    if (inCircle(state.selected, x, y))
        return state.selected;
    if (state.selected && settings.zonesOne)
        return hit && pieceOfHit(hit) === state.selected ? state.selected : null;
    if (inCircle(state.hoverPiece, x, y))
        return state.hoverPiece;
    return hit ? pieceOfHit(hit) : null;
}
/** A point of the piece's middle plane (facing the camera) under the cursor: where it is held off the piece. */
function pointNear(piece, x, y) {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const c = centreOf(piece);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), c);
    return raycaster.ray.intersectPlane(plane, new THREE.Vector3()) || c;
}
/** The piece's middle on the screen, its circle's radius, and whether (x, y) is out of the middle zone. */
export function grabZone(piece, x, y) {
    const c = screenOf(piece), r = zoneRadius();
    return { c, r, edge: Math.hypot(x - c.x, y - c.y) > MIDDLE * r };
}
// the cursor tells which: move in the middle, turn on the edge
canvas.addEventListener("pointermove", (e) => {
    if (!gestures() || state.drag || e.buttons || menuOpen()) {
        if (menuOpen())
            state.hoverPiece = null;
        return;
    }
    const piece = activePiece(e.clientX, e.clientY, hitPiece(e.clientX, e.clientY));
    const zone = piece ? (grabZone(piece, e.clientX, e.clientY).edge ? "edge" : "middle") : "";
    canvas.dataset.zone = zone;
    state.hoverPiece = piece;
    state.hoverZone = zone;
});
window.addEventListener("pointermove", (e) => {
    if (state.pendingCard && e.pointerId === state.pendingCard.id && !state.drag) {
        // a card pulled up out of the tray: its piece comes under the pointer
        if (state.pendingCard.y - e.clientY > 30) {
            const p = state.pendingCard.piece;
            state.pendingCard = null;
            select(p);
            // start the drag from where the piece is on the screen, so it walks to the pointer
            const c = screenOf(p);
            dragTo(beginMove(e.pointerId, p, c.x, c.y, "all"), e.clientX, e.clientY);
        }
        return;
    }
    if (!state.drag || e.pointerId !== state.drag.id)
        return;
    state.drag.px = e.clientX;
    state.drag.py = e.clientY;
    if (state.drag.kind === "move") {
        // Shift pressed or released mid-drag: go on from here with the other moves
        if (state.drag.offer !== "axis" && e.shiftKey !== (state.drag.offer === "depth") && !state.drag.axes.length) {
            const { id, piece, grabLocal } = state.drag;
            beginMove(id, piece, e.clientX, e.clientY, e.shiftKey ? "depth" : "all", grabLocal && viewOf(piece).mesh.localToWorld(grabLocal.clone())).grabLocal = grabLocal;
        }
        dragTo(state.drag, e.clientX, e.clientY);
    }
    else if (state.drag.kind === "edge") {
        turnTo(state.drag, e.clientX, e.clientY);
    }
    else if (state.drag.rail) {
        turnAlong(state.drag, state.drag.piece, e.clientX, e.clientY);
    }
    else {
        const dx = e.clientX - state.drag.cx, dy = e.clientY - state.drag.cy;
        if (Math.hypot(dx, dy) < 14)
            return; // too near the middle to tell the direction
        turnBy(state.drag, state.drag.piece, Math.atan2(dy, dx));
    }
});
export function endDrag() {
    if (state.drag?.kind === "edge")
        endTurn(state.drag);
    else if (state.drag?.kind === "rot")
        endSpin(state.drag);
    else if (state.drag)
        viewOf(state.drag.piece).slide.set(0, 0, 0);
    state.drag = null;
    ring.classList.add("hidden");
    drawGuide([]);
    state.pendingCard = null;
    document.body.classList.remove("dragging");
}
window.addEventListener("pointerup", (e) => {
    if (!((state.drag && e.pointerId === state.drag.id) || (state.pendingCard && e.pointerId === state.pendingCard.id)))
        return;
    // a piece let go right out of the box goes back to the tray
    const out = settings.outToTray && state.drag && state.drag.kind === "move" && farOut(state.drag.piece) ? state.drag.piece : null;
    // a click (no move, no turn) inside the active piece's circle: on another piece selects that one, off
    // the pieces lets the active one go
    const drag = state.drag, turned = drag?.kind === "rot" && (!!drag.live || Math.abs(drag.acc) > (drag.rail ? 0.2 : 0.1));
    const click = state.drag && !(state.drag.kind === "move" && state.drag.moved) && !state.drag.done && !turned && Math.hypot(e.clientX - (state.drag.sx ?? NaN), e.clientY - (state.drag.sy ?? NaN)) < 10;
    const other = click ? state.drag?.other : null, off = click && !!state.drag?.off;
    endDrag();
    if (out)
        backToTray(out);
    if (axisByAxis()) {
        // a click: the right button lets the piece go, the left one passes to the next axis; not the one that took it
        if (click && drag && !drag.taken) {
            if (drag.kind === "rot" && !drag.rail)
                select(null);
            else
                later.axisClick(e.clientX, e.clientY);
        }
        return;
    }
    if (drag?.kind === "rot")
        return;
    if (other)
        select(other);
    if (off)
        letGo();
});
window.addEventListener("pointercancel", endDrag);
canvas.addEventListener("contextmenu", (e) => { if (gestures())
    e.preventDefault(); });
canvas.addEventListener("dblclick", (e) => {
    if (!gestures() || axisByAxis())
        return; // there two clicks are two axes on
    const hit = hitPiece(e.clientX, e.clientY);
    if (hit) {
        if (state.selected !== pieceOfHit(hit) && !select(pieceOfHit(hit)))
            return;
        doRotate(e.shiftKey ? "spinL" : "spinR");
    }
});
provide({ endDrag, grabZone, moveOne, startGesture });
