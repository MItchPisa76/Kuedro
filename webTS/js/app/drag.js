// A piece that follows the pointer.
import * as THREE from "../../vendor/three.module.min.js?v=57453f2d0b";
import { t } from "./language.js?v=57453f2d0b";
import { settings } from "./settings.js?v=57453f2d0b";
import { D, S, game, isLocked, pieceLabel } from "./current-game.js?v=57453f2d0b";
import { toast } from "./ui.js?v=57453f2d0b";
import { camera, canvas, toScreen } from "./scene.js?v=57453f2d0b";
import { viewOf } from "./views.js?v=57453f2d0b";
import { axisByAxis, gestures } from "./controls.js?v=57453f2d0b";
import { select } from "./selection.js?v=57453f2d0b";
import { doRotate, gridAxes, turnPiece, turnsOf } from "./moves.js?v=57453f2d0b";
import { menuOpen } from "./keyboard.js?v=57453f2d0b";
import { hitPiece, letGo, pieceOfHit, raycaster } from "./canvas-pointer.js?v=57453f2d0b";
import { AXES3, MIDDLE, TURN_AT, axisOption, centreOf, closest, len2, moveOptions, turnOptions, zoneRadius } from "./gesture-options.js?v=57453f2d0b";
import { drawGuide, drawMoveGuide, drawTurnGuide } from "./arrows.js?v=57453f2d0b";
import { state } from "./state.js?v=57453f2d0b";
import { later, provide } from "./links.js?v=57453f2d0b";
const insideBox = (piece) => piece.worldCells().some((c) => c.every((v, i) => v >= 0 && v < D[i]));
/** How many steps the piece is out of the box: 0 if any cell is in it, 1 right next to it, and so on. */
export const outBy = (piece) => Math.min(...piece.worldCells().map((c) => Math.max(...c.map((v, i) => (v < 0 ? -v : v >= D[i] ? v - D[i] + 1 : 0)))));
const FAR_OUT = 4; // out of the box (1) and then 3 more steps away
/** Out of the box and then taken at least 3 steps further, or out of sight: back to the tray. */
function farOut(piece) {
    if (!piece.onBoard || insideBox(piece))
        return false;
    if (outBy(piece) >= FAR_OUT)
        return true;
    const c = toScreen(centreOf(piece));
    return c.x < 0 || c.y < 0 || c.x > window.innerWidth || c.y > window.innerHeight;
}
/** Would this step take it so far out of the box that it goes back to the tray? */
function tooFar(piece, axis) {
    const now = outBy(piece), at = piece.pos;
    piece.pos = at.map((v, i) => v + axis[i]);
    const then = outBy(piece);
    piece.pos = at;
    return then >= FAR_OUT && then > now;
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
/** A piece about to follow the pointer from (x, y). */
export function newMove(id, piece, x, y, offer) {
    const d = { id, piece, kind: "move", offer, ax: x, ay: y, lx: x, ly: y, lock: null };
    if (offer === "axis")
        d.lock = dragMoves(d)[0];
    return d;
}
function beginMove(id, piece, x, y, offer) {
    const d = newMove(id, piece, x, y, offer);
    state.drag = d;
    showMoves(d, dragMoves(d));
    document.body.classList.add("dragging");
    return d;
}
/** The moves on offer now. */
function dragMoves(d) {
    if (d.offer === "all")
        return moveOptions(d.piece);
    return [axisOption(d.piece, d.offer === "axis" ? later.axisInHand(d.piece) : gridAxes().fwd)];
}
/** Their arrows; the axis in hand has its own lines (axis-moves.ts). */
function showMoves(d, options, chosen = null) {
    if (d.offer !== "axis")
        drawMoveGuide(d.piece, options, chosen);
}
/**
 * Follows the pointer cell by cell. The way the pointer heads since the last step picks the move (the
 * closest one on offer; a short wiggle keeps the move already taken), and how far it went along that
 * move's screen direction from where the piece stands says when to take the next cell.
 */
export function dragTo(d, x, y) {
    for (let n = 0; n < 24; n++) {
        let opts = dragMoves(d);
        // one gesture per press: once a move is taken only its axis stays on offer, forward and back
        const lock = d.lock;
        if (lock) {
            const same = opts.find((o) => o.axis.join() === lock.axis.join());
            opts = [same ?? axisOption(d.piece, lock.axis)];
        }
        const fx = x - d.lx, fy = y - d.ly;
        let best = null;
        if (lock) {
            // on the rail: which way is where the pointer is along it, forward or back
            const o = opts[0], along = o.v.x * (x - d.ax) + o.v.y * (y - d.ay);
            best = { o, sign: along >= 0 ? 1 : -1 };
        }
        else if (Math.hypot(fx, fy) >= 8)
            best = closest(opts, fx, fy);
        if (!best)
            break;
        const b = best;
        // the way of the move on the screen, and how far the pointer goes for one cell: never less than
        // STEP_MIN, or an axis seen almost end on would run many cells at a touch
        const l = len2(b.o.v) || 1, ux = (b.o.v.x * b.sign) / l, uy = (b.o.v.y * b.sign) / l;
        const step = Math.max(b.o.len, STEP_MIN) / settings.sens;
        const cells = (ux * (x - d.ax) + uy * (y - d.ay)) / step;
        // between two cells the piece follows the pointer
        viewOf(d.piece).slide.set(b.o.axis[0], b.o.axis[1], b.o.axis[2]).multiplyScalar(b.sign * S * THREE.MathUtils.clamp(cells, 0, 0.6));
        if (cells < 0.6) {
            showMoves(d, opts, lock ? b : null);
            break;
        }
        const piece = d.piece, way = b.o.axis.map((v) => v * b.sign);
        if (d.near && tooFar(piece, way)) {
            viewOf(piece).slide.set(0, 0, 0);
            break;
        }
        if (!game.move(piece, way))
            break;
        // the piece stands one step further on the screen; the next step waits for the pointer to go on
        d.ax += ux * step;
        d.ay += uy * step;
        d.lx = x;
        d.ly = y;
        d.lock = b.o;
        d.lockSign = b.sign;
        showMoves(d, [b.o], b);
    }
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
/** Turns the piece round the view axis with the pointer. */
export function turnBy(t, piece, ang) {
    let d = ang - t.ang;
    if (d > Math.PI)
        d -= 2 * Math.PI;
    if (d < -Math.PI)
        d += 2 * Math.PI;
    t.ang = ang;
    spin(t, piece, d);
}
/** Turns the piece with the pointer along its rail. */
export function turnAlong(t, piece, x, y) {
    const { rail } = t;
    if (!rail)
        return;
    const px = rail.v.x * (x - rail.x) + rail.v.y * (y - rail.y);
    rail.x = x;
    rail.y = y;
    spin(t, piece, ((px / TURN_PX) * Math.PI) / 2);
}
/** The pointer went on by this angle; a turn is made when it went far enough. */
function spin(t, piece, angle) {
    t.acc += angle * settings.sens;
    if (!t.live) {
        if (Math.abs(t.acc) < SPIN_START)
            return; // two fingers zooming always twist a little
        // screen y goes down, so a positive angle is clockwise for the player: round the axis going away
        const axis = t.rail?.axis ?? gridAxes().fwd;
        t.live = { piece, axis, swing: viewOf(piece).swing(axis, 0, true), made: 0 };
    }
    const { axis, swing } = t.live, turns = (sign) => turnsOf(piece)(axis.map((v) => v * sign));
    while (Math.abs(t.acc) >= TURN_AT) {
        const sign = Math.sign(t.acc), quarters = turns(sign);
        if (quarters)
            game.rotate(piece, axis.map((v) => v * sign), quarters);
        else {
            if (!t.told)
                turnPiece(piece, axis, 0); // says why not
            // on a rail it waits there: going back is felt at once
            if (t.rail) {
                t.told = true;
                t.acc = sign * TURN_AT * 0.99;
                break;
            }
        }
        t.live.made += (sign * quarters * Math.PI) / 2;
        t.acc -= sign * (Math.PI / 2);
    }
    swing.angle = t.live.made + t.acc * turns(Math.sign(t.acc));
}
/** The pointer lets go: the piece settles in the orientation it has. */
export function endSpin(t) {
    if (!t.live)
        return;
    t.live.swing.angle = t.live.made;
    t.live.swing.held = false;
    t.live = undefined;
}
/** Turns the piece held by the edge along with the pointer. */
function turnTo(d, x, y) {
    const dx = x - d.x0, dy = y - d.y0, far = Math.hypot(dx, dy) * settings.sens;
    if (d.live && !d.live.state && far < TURN_START * 0.7) {
        // back where it was taken: free to go another way
        letTurn(d);
        drawTurnGuide(d.options);
    }
    if (!d.live) {
        if (far < TURN_START)
            return;
        const best = closest(d.options, dx, dy);
        if (!best) {
            // not along any of the paths shown: when it goes along one left out as of no use, says so (once)
            if (!d.told && far >= TURN_PX * TURN_ON && closest(turnOptions(d.piece, d.x0, d.y0, true), dx, dy)?.o.arcs?.every((t) => !t.quarters)) {
                d.told = true;
                turnPiece(d.piece, AXES3[0], 0);
            }
            return;
        }
        d.live = { o: best.o, swing: viewOf(d.piece).swing(best.o.axis, 0, true), state: 0 };
        d.done = true;
        drawTurnGuide([best.o], best);
    }
    // how far along the arc, from -1 (the turn back) to 1; beyond, the start comes along, so that going back
    // is felt at once
    const { o, swing, state } = d.live, l = len2(o.v), px = TURN_PX / settings.sens;
    const quarters = (sign) => o.arcs?.find((t) => t.sign === sign)?.quarters ?? 0;
    const go = (o.v.x * dx + o.v.y * dy) / l / px, part = THREE.MathUtils.clamp(go, quarters(-1) ? -1 : 0, quarters(1) ? 1 : 0);
    d.x0 += ((go - part) * px * o.v.x) / l;
    d.y0 += ((go - part) * px * o.v.y) / l;
    const sign = Math.sign(part);
    swing.angle = (part * quarters(sign) * Math.PI) / 2;
    // the game follows: the turn is made well before its end, and undone nearer the start
    const now = Math.abs(part) >= (sign === state ? TURN_OFF : TURN_ON) ? sign : 0;
    if (now === state)
        return;
    if (state)
        game.rotate(d.piece, o.axis.map((v) => -v * state), quarters(state));
    if (now)
        game.rotate(d.piece, o.axis.map((v) => v * now), quarters(now));
    d.live.state = now;
    drawTurnGuide([o], now ? { o, sign: now } : null);
}
/** The pointer lets the turn go: the piece settles in the orientation it has in the game. */
function letTurn(d) {
    if (!d.live)
        return;
    const { o, swing, state } = d.live;
    swing.angle = (state * (o.arcs?.find((t) => t.sign === state)?.quarters ?? 0) * Math.PI) / 2;
    swing.held = false;
    d.live = undefined;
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
        // taken by the edge: the drag turns it, one turn per drag
        const options = turnOptions(piece, e.clientX, e.clientY);
        d = state.drag = { id: e.pointerId, piece, kind: "edge", x0: e.clientX, y0: e.clientY, centre: z.c, done: false, options, grabLocal, px: e.clientX, py: e.clientY };
        drawTurnGuide(options);
    }
    else {
        d = beginMove(e.pointerId, piece, e.clientX, e.clientY, offerOf(e));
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
const STEP_MIN = 22; // the least the pointer goes for one cell, in pixels
// turning by the edge, in pixels of the pointer: from TURN_START the piece follows, at TURN_PX it is turned.
// The game counts the turn from the share TURN_ON on, and no more back under TURN_OFF.
const TURN_START = 8, TURN_PX = 80, TURN_ON = 0.4, TURN_OFF = 0.28;
const SPIN_START = 0.2; // round the view axis: the angle (radians) from which the piece follows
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
        if (state.drag.offer !== "axis" && e.shiftKey !== (state.drag.offer === "depth") && !state.drag.lock) {
            const { id, piece, grabLocal } = state.drag;
            beginMove(id, piece, e.clientX, e.clientY, e.shiftKey ? "depth" : "all").grabLocal = grabLocal;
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
        letTurn(state.drag);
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
    const click = state.drag && !(state.drag.kind === "move" && state.drag.lockSign) && !state.drag.done && !turned && Math.hypot(e.clientX - (state.drag.sx ?? NaN), e.clientY - (state.drag.sy ?? NaN)) < 10;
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
provide({ endDrag, endSpin, grabZone, moveOne, startGesture, turnBy });
