// Touch and mouse on the scene: view, zoom, taps.
import * as THREE from "../../vendor/three.module.min.js?v=fbaa5058c9";
import { settings } from "./settings.js?v=fbaa5058c9";
import { isLocked } from "./current-game.js?v=fbaa5058c9";
import { camera, canvas } from "./scene.js?v=fbaa5058c9";
import { orbit } from "./camera.js?v=fbaa5058c9";
import { views } from "./views.js?v=fbaa5058c9";
import { axisByAxis, gestures } from "./controls.js?v=fbaa5058c9";
import { select } from "./selection.js?v=fbaa5058c9";
import { zoomGestureUsed } from "./screen-options.js?v=fbaa5058c9";
import { closeMenus, menuOpen } from "./keyboard.js?v=fbaa5058c9";
import { state } from "./state.js?v=fbaa5058c9";
import { later } from "./links.js?v=fbaa5058c9";
const pointers = new Map();
let gesture = null;
export const raycaster = new THREE.Raycaster();
canvas.addEventListener("pointerdown", (e) => {
    // with a menu open a touch on the scene only closes the menu
    if (menuOpen()) {
        closeMenus();
        e.preventDefault();
        return;
    }
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size > 1)
        later.endDrag();
    if (pointers.size === 1 && gestures() && !later.onVisitor(e.clientX, e.clientY) && later.startGesture(e)) {
        gesture = null;
        return;
    }
    if (pointers.size === 1)
        gesture = { type: "tap", sx: e.clientX, sy: e.clientY, t: performance.now() };
    else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        gesture = { type: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), acc: 0 };
    }
});
canvas.addEventListener("pointermove", (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev)
        return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (!gesture || state.drag)
        return;
    if (gesture.type === "pinch" && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (gesture.d > 0 && d > 0)
            orbit.zoom *= gesture.d / d;
        gesture.d = d;
        gesture.d0 ??= d;
        if (Math.abs(d - gesture.d0) > 40)
            zoomGestureUsed(); // a real pinch, not two fingers twisting
        // "Gesti": two fingers twisting turn the selected piece around the view axis
        if (gestures() && state.selected && state.selected.onBoard)
            later.turnBy(gesture, state.selected, Math.atan2(b.y - a.y, b.x - a.x));
        return;
    }
    if (gesture.type === "tap" && Math.hypot(cur.x - gesture.sx, cur.y - gesture.sy) > 10)
        gesture.type = "orbit";
    if (gesture.type === "orbit") {
        const k = ((Math.PI * 1.1) / Math.max(320, window.innerHeight)) * settings.viewSpeed;
        orbit.theta -= (cur.x - prev.x) * k;
        orbit.phi += (cur.y - prev.y) * k;
    }
});
const endPointer = (e) => {
    if (!pointers.has(e.pointerId))
        return;
    pointers.delete(e.pointerId);
    if (gesture?.type === "pinch")
        later.endSpin(gesture);
    if (gesture && gesture.type === "tap" && pointers.size === 0 && performance.now() - gesture.t < 600)
        pick(e.clientX, e.clientY);
    if (pointers.size === 0)
        gesture = null;
    else if (gesture && gesture.type === "pinch")
        gesture = { type: "orbit-wait" };
};
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (menuOpen())
    return; orbit.zoom *= Math.exp(e.deltaY * 0.0012); zoomGestureUsed(); }, { passive: false });
/** The piece a ray hit (each mesh knows its view). */
export const pieceOfHit = (h) => h.object.userData.view.piece;
export function hitPiece(x, y) {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    // the pieces laid by the challenge cannot be taken: a touch on them turns the view
    const meshes = views.filter((v) => v.piece.onBoard && !isLocked(v.piece)).map((v) => v.mesh);
    return raycaster.intersectObjects(meshes, false)[0] || null;
}
function pick(x, y) {
    if (later.tapVisitor(x, y))
        return; // the cat, before whatever is behind it
    // axis by axis, with a piece in hand every click is for its axes
    if (axisByAxis() && state.selected?.onBoard) {
        later.axisClick(x, y);
        return;
    }
    const hit = hitPiece(x, y);
    if (hit)
        select(pieceOfHit(hit));
    else
        letGo();
}
/** A click off the pieces lets the selected one go, as «Fatto» does (setting clickOut). */
export function letGo() {
    if (!state.selected || !settings.clickOut)
        return;
    state.hoverPiece = null; // the pointer may still be in its circle: no zones round the piece just left
    state.hoverZone = "";
    select(null);
}
