import { LIGHT } from "../light.js?v=6295334295";
import { $ } from "../dom.js?v=6295334295";
import { LOOK } from "./looks.js?v=6295334295";
import { settings } from "./settings.js?v=6295334295";
import { S, game, goal } from "./current-game.js?v=6295334295";
import { ui } from "./ui.js?v=6295334295";
import { camera, renderer, scene, selLight } from "./scene.js?v=6295334295";
import { band, fitDistance, freeArea, orbit, updateCamera } from "./camera.js?v=6295334295";
import { party, partyTime } from "./party.js?v=6295334295";
import { viewOf, views } from "./views.js?v=6295334295";
import { THUMB_LABEL, formThumbs, goalThumbs, thumbCam, thumbDistance, thumbHolder, thumbScene, thumbTurn } from "./thumbs.js?v=6295334295";
import { formCards, trayCards } from "./selection.js?v=6295334295";
import { goalCards, syncMenu } from "./goal-menu.js?v=6295334295";
import { preview, previewOpen } from "./challenge.js?v=6295334295";
import { showSettings } from "./settings-panel.js?v=6295334295";
import { refresh } from "./progress.js?v=6295334295";
import { holeMat, holeMesh } from "./holes.js?v=6295334295";
import { overlapGroup, overlapMat } from "./overlap.js?v=6295334295";
import { tmpV } from "./moves.js?v=6295334295";
import { hintGroup, hintMat } from "./hints.js?v=6295334295";
import { forgetMoves } from "./undo.js?v=6295334295";
import { drawZones } from "./zones.js?v=6295334295";
import { axisFrame } from "./axis-moves.js?v=6295334295";
import { sticksFrame } from "./sticks.js?v=6295334295";
import { timerFrame } from "./timer.js?v=6295334295";
import { playFrame } from "./play-stats.js?v=6295334295";
import { visitorFrame } from "./visitor.js?v=6295334295";
import { state } from "./state.js?v=6295334295";
function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();
{
    const fa = freeArea();
    orbit.dist = fitDistance(fa.bottom - fa.top, fa.right - fa.left);
    orbit.shift = window.innerHeight / 2 - (fa.top + fa.bottom) / 2;
    orbit.shiftX = window.innerWidth / 2 - (fa.left + fa.right) / 2;
}
function renderThumb(group, radius, rect, clip, t, opts = {}) {
    const x = Math.max(rect.left, clip.left), y = Math.max(rect.top, clip.top);
    const r = Math.min(rect.right, clip.right), b = Math.min(rect.bottom, clip.bottom);
    if (r - x < 2 || b - y < 2)
        return;
    const H = window.innerHeight;
    // the label sits at the bottom of the card: draw the piece a bit higher
    const vw = rect.width, vh = rect.height - (opts.pad ?? THUMB_LABEL);
    renderer.setViewport(rect.left, H - rect.top - vh, vw, vh);
    renderer.setScissor(x, H - b, r - x, b - y);
    thumbCam.aspect = vw / vh;
    thumbCam.position.set(0, 0, thumbDistance(radius));
    thumbCam.lookAt(0, 0, 0);
    thumbCam.updateProjectionMatrix();
    thumbHolder.clear();
    thumbHolder.add(group);
    if (opts.rot)
        thumbHolder.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    else
        thumbHolder.rotation.copy(thumbTurn(t));
    renderer.clearDepth();
    renderer.render(thumbScene, thumbCam);
}
// At rest: the pieces on the board where they go, the camera done easing and drawn from the same place
// as the frame before. kuedroTest.settled() waits for 2 such frames in a row (drawn ones, so the
// matrices used to aim on the screen are the ones the pointer meets).
export let restFrames = 0, lastOrbit = "";
function atRest() {
    const fa = state.drag && band ? band : freeArea(), h = window.innerHeight, w = window.innerWidth;
    const sig = [orbit.theta, orbit.phi, orbit.zoom].join();
    const same = sig === lastOrbit;
    lastOrbit = sig;
    const camOk = same && Math.abs(h / 2 - (fa.top + fa.bottom) / 2 - orbit.shift) < 0.5 && Math.abs(w / 2 - (fa.left + fa.right) / 2 - orbit.shiftX) < 0.5
        && Math.abs(fitDistance(fa.bottom - fa.top, fa.right - fa.left) * orbit.zoom - orbit.dist) < 0.01 * orbit.dist;
    return camOk && views.every((v) => v.piece.onBoard ? (!v.flying && !v.swinging && !v.reaction && !v.print.shine && !v.inTray && v.group.position.distanceTo(v.targetPos) < 0.01 && v.group.quaternion.angleTo(v.targetQuat) < 0.002) : v.inTray);
}
let last = performance.now();
export function frame(now) {
    // never below 0: the first frame's time can be earlier than the page's own clock read when it started
    // (rAF gives the frame's start), and a negative step would throw the camera far off (k < 0 in updateCamera)
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (partyTime() !== null && party.surprise === "spin")
        orbit.theta += dt * ((Math.PI * 2) / party.seconds); // one turn round the figure
    updateCamera(dt);
    sticksFrame(dt);
    visitorFrame(now);
    timerFrame(now);
    playFrame(now);
    for (const v of views)
        v.update(dt, v.piece === state.selected, game.solved);
    if (overlapGroup.visible)
        overlapMat.opacity = 0.55 + 0.2 * Math.sin(now / 200);
    if (hintGroup.visible)
        hintMat.opacity = 0.32 + 0.16 * Math.sin(now / 260);
    if (holeMesh.visible)
        holeMat.opacity = 0.5 + 0.25 * Math.sin(now / 200);
    drawZones();
    axisFrame();
    if (state.selected && state.selected.onBoard) {
        const v = viewOf(state.selected);
        v.group.getWorldPosition(tmpV);
        selLight.position.copy(tmpV).add(camera.position.clone().sub(tmpV).setLength(S * 1.6));
        selLight.intensity = Math.PI * LOOK.selectLight * settings.light / LIGHT.normal;
        selLight.distance = S * LOOK.selectReach;
    }
    else
        selLight.intensity = 0;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    renderer.clear();
    // the figure picker and the solution dialog stand alone: the board, its figure and the pieces are
    // drawn only once the game starts (and not behind the menu when it is opened again)
    const menuOpen = !ui.goalPanel.classList.contains("hidden") || previewOpen();
    if (!menuOpen)
        renderer.render(scene, camera);
    restFrames = atRest() ? restFrames + 1 : 0;
    syncMenu(menuOpen);
    // card thumbnails: drawn into the canvas behind each transparent card
    renderer.setScissorTest(true);
    const t = now / 1000;
    const trayClip = ui.tray.getBoundingClientRect();
    for (const c of trayCards) {
        const v = viewOf(c.piece);
        if (!v.inTray)
            continue; // on the board or flying
        renderThumb(v.thumb, v.thumbRadius, c.el.getBoundingClientRect(), trayClip, t);
    }
    if (!ui.goalPanel.classList.contains("hidden")) {
        const clip = ui.goalGrid.getBoundingClientRect();
        goalCards.forEach((c, i) => renderThumb(goalThumbs[i].group, goalThumbs[i].radius, c.el.getBoundingClientRect(), clip, t));
    }
    if (previewOpen() && preview.sol && preview.jollyForm != null && formThumbs[preview.jollyForm]) {
        const ft = formThumbs[preview.jollyForm], jr = $("pvJollyCard").getBoundingClientRect();
        renderThumb(ft.group, ft.radius, jr, jr, t);
    }
    if (previewOpen() && preview.sol) {
        const r = $("pvView").getBoundingClientRect();
        // turning slowly by itself, but not while dragged
        if (!preview.drag)
            preview.yaw += dt * 0.35;
        renderThumb(preview.group, preview.radius, r, $("previewPanel").getBoundingClientRect(), t, { pad: 0, rot: [preview.pitch, preview.yaw, 0] });
    }
    if (!ui.jollyPanel.classList.contains("hidden")) {
        const clip = ui.jollyGrid.getBoundingClientRect();
        formCards.forEach((c) => renderThumb(formThumbs[c.index].group, formThumbs[c.index].radius, c.el.getBoundingClientRect(), clip, t));
    }
    renderer.setScissorTest(false);
    requestAnimationFrame(frame);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({
    goal: goal && goal.name,
    pieces: game.pieces.map((p) => ({ b: p.onBoard, pos: p.pos, rot: p.rot, f: p.formIndex })),
    orbit: { t: orbit.theta, p: orbit.phi, z: orbit.zoom },
}));
function restore(d) {
    if (!d || !Array.isArray(d.pieces) || d.pieces.length !== game.pieces.length)
        return;
    if ((d.goal || null) !== (goal ? goal.name : null))
        return;
    d.pieces.forEach((s, i) => {
        const p = game.pieces[i];
        if (p.forms && game.jollyChoice.includes(s.f)) {
            p.formIndex = s.f;
            p.setCells(p.forms[s.f].cells);
            viewOf(p).rebuild();
        }
        p.onBoard = !!s.b;
        if (Array.isArray(s.pos))
            p.pos = s.pos;
        if (Number.isInteger(s.rot))
            p.rot = s.rot;
    });
    if (d.orbit) {
        orbit.theta = d.orbit.t;
        orbit.phi = d.orbit.p;
        orbit.zoom = d.orbit.z;
    }
    game.emit();
    forgetMoves();
}
if (hot?.ready)
    hot.ready(restore);
refresh();
// opened without a figure in the address: start from the figure picker
showSettings();
