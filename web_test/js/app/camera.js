// The camera: the view that turns round the figure, framed in the free part of the screen.
import * as THREE from "../../vendor/three.module.min.js?v=6295334295";
import { $, find } from "../dom.js?v=6295334295";
import { homeZoom } from "./device.js?v=6295334295";
import { LOOK } from "./looks.js?v=6295334295";
import { game } from "./current-game.js?v=6295334295";
import { ui } from "./ui.js?v=6295334295";
import { boardSize, camera } from "./scene.js?v=6295334295";
import { state } from "./state.js?v=6295334295";
const flat = game.dims[1] === 1;
export const orbit = { theta: THREE.MathUtils.degToRad(flat ? 20 : 35), phi: THREE.MathUtils.degToRad(flat ? 55 : 28), dist: 30, zoom: homeZoom, shift: 0, shiftX: 0 };
export const orbitHome = { theta: orbit.theta, phi: orbit.phi, zoom: homeZoom };
/** Free screen area between the top bar and the dock: the board is framed there. */
const landscapeMQ = window.matchMedia("(orientation: landscape) and (max-height: 600px)");
export function freeArea() {
    const w = window.innerWidth, h = window.innerHeight;
    const top = find(document, ".topbar").getBoundingClientRect().bottom;
    let bottom = Math.min(h, find(document, ".dock").getBoundingClientRect().top);
    let left = 0, right = w;
    if (landscapeMQ.matches) {
        // landscape: the controls float on the right, above the tray
        bottom = Math.min(h, ui.tray.getBoundingClientRect().top);
        const controls = ui.controls.getBoundingClientRect(); // no width: hidden
        if (controls.width)
            right = Math.max(w * 0.4, controls.left - 8);
        left = 56; // camera buttons
        const sticks = document.querySelectorAll(".stick"); // the two sticks, if shown, one on each side
        for (const s of sticks) {
            const r = s.getBoundingClientRect();
            if (r.width && r.left < w / 2)
                left = Math.max(left, r.right + 8);
            else if (r.width)
                right = Math.min(right, r.left - 8);
        }
    }
    const jolly = $("jollyPanel");
    if (!jolly.classList.contains("hidden")) {
        // the figure stays in sight while a form is chosen: above the panel (a row) or beside it (a column)
        const r = jolly.getBoundingClientRect();
        if (r.width > w * 0.6)
            bottom = Math.min(bottom, r.top);
        else if (r.left + r.right > w)
            right = Math.min(right, r.left - 8);
        else
            left = Math.max(left, r.right + 8);
    }
    return { top, bottom: Math.max(top + 120, bottom), left, right };
}
/** Camera distance that fits the whole box in a band `bandH` pixels high. */
export function fitDistance(bandH = window.innerHeight, bandW = window.innerWidth) {
    const r = boardSize.length() / 2;
    const t = Math.tan(THREE.MathUtils.degToRad(LOOK.fov) / 2);
    const vband = 2 * Math.atan(t * bandH / window.innerHeight);
    const hband = 2 * Math.atan(t * camera.aspect * bandW / window.innerWidth);
    return r / Math.sin(Math.min(vband, hband) / 2) * 1.02;
}
const camTarget = new THREE.Vector3(0, 0, 0);
export let band = null; // the free area the board is framed in
export function updateCamera(dt) {
    orbit.phi = THREE.MathUtils.clamp(orbit.phi, -1.45, 1.45);
    orbit.zoom = THREE.MathUtils.clamp(orbit.zoom, 0.4, 2.6);
    // keep the board centred in the free band (it moves when the controls open)
    const h = window.innerHeight, w = window.innerWidth;
    // not during a drag: taking a piece opens its controls, and the board would slip away under the pointer
    if (!band || !state.drag)
        band = freeArea();
    const fa = band;
    const k = 1 - Math.exp(-dt * 8);
    orbit.shift += (h / 2 - (fa.top + fa.bottom) / 2 - orbit.shift) * k;
    orbit.shiftX += (w / 2 - (fa.left + fa.right) / 2 - orbit.shiftX) * k;
    orbit.dist += (fitDistance(fa.bottom - fa.top, fa.right - fa.left) * orbit.zoom - orbit.dist) * k;
    camera.setViewOffset(w, h, orbit.shiftX, orbit.shift, w, h);
    const cp = Math.cos(orbit.phi);
    camera.position.set(camTarget.x + orbit.dist * cp * Math.sin(orbit.theta), camTarget.y + orbit.dist * Math.sin(orbit.phi), camTarget.z + orbit.dist * cp * Math.cos(orbit.theta));
    camera.lookAt(camTarget);
}
