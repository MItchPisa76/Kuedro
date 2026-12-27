// «Schermo»: zoom buttons, «0 / 13», empty places.
import * as THREE from "../../vendor/three.module.min.js?v=b273e3117f";
import { settings, store } from "./settings.js?v=b273e3117f";
import { S, game } from "./current-game.js?v=b273e3117f";
import { cellToWorld, scene } from "./scene.js?v=b273e3117f";
import { provide } from "./links.js?v=b273e3117f";
// Zoom buttons: shown, hidden, or «Intelligente» (hidden once the wheel or two fingers have zoomed,
// remembered); the «0 / 13» chip can go; the empty cells of the figure are drawn as only
// the outline, as before (outline, see-through figure, floor grid) or as every cube still missing.
let zoomUsed = store.get("kuedro.zoomUsed") === "1";
/** The wheel or a pinch zoomed: with «Intelligente» the buttons are not needed any more. */
export function zoomGestureUsed() {
    if (zoomUsed)
        return;
    zoomUsed = true;
    store.set("kuedro.zoomUsed", "1");
    applyScreen();
}
export const emptyCubes = new THREE.LineSegments(undefined, new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.45 }));
emptyCubes.position.copy(cellToWorld([0, 0, 0]));
emptyCubes.visible = false;
scene.add(emptyCubes);
let emptyKey = null;
/** The edges of every empty cell of the figure, a little inside it (only with «Tutti i cubi»). */
function showEmptyCubes() {
    const on = settings.emptyCells === "cubes";
    emptyCubes.visible = on;
    if (!on) {
        emptyKey = null;
        return;
    }
    const filled = new Set();
    for (const p of game.pieces)
        if (p.onBoard)
            for (const c of p.worldCells())
                filled.add(String(c));
    const cells = game.targetCells.filter((c) => !filled.has(String(c)));
    const k = cells.map(String).join("|");
    if (k === emptyKey)
        return;
    emptyKey = k;
    const h = S * 0.46, pos = [];
    for (const c of cells) {
        const o = [c[0] * S, c[1] * S, c[2] * S];
        // the 12 edges: along each axis, at the 4 corners of the other two
        for (let ax = 0; ax < 3; ax++)
            for (const a of [-h, h])
                for (const b of [-h, h]) {
                    const p0 = [0, 0, 0], p1 = [0, 0, 0];
                    p0[ax] = -h;
                    p1[ax] = h;
                    p0[(ax + 1) % 3] = p1[(ax + 1) % 3] = a;
                    p0[(ax + 2) % 3] = p1[(ax + 2) % 3] = b;
                    pos.push(o[0] + p0[0], o[1] + p0[1], o[2] + p0[2], o[0] + p1[0], o[1] + p1[1], o[2] + p1[2]);
                }
    }
    emptyCubes.geometry?.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    emptyCubes.geometry = g;
}
game.onChange(showEmptyCubes);
export function applyScreen() {
    const hideZoom = settings.zoomBtns === "hide" || (settings.zoomBtns === "auto" && zoomUsed);
    document.body.classList.toggle("nozoom", hideZoom);
    document.body.classList.toggle("noprogress", !settings.progress);
    for (const n of ["targetGhost", "floorGrid"]) {
        const o = scene.getObjectByName(n);
        if (o)
            o.visible = settings.emptyCells !== "outline";
    }
    showEmptyCubes();
}
provide({ applyScreen });
