// What the browser tests use (tests/e2e).
import * as THREE from "../../vendor/three.module.min.js?v=f55b72a0de";
import { outline, overlap, pieceMask } from "../photo.js?v=f55b72a0de";
import { find } from "../dom.js?v=f55b72a0de";
import { ROTATIONS, challengeFrom } from "../game.js?v=f55b72a0de";
import { logoMaterial } from "../material.js?v=f55b72a0de";
import { ADMIN, profile, reduced, settings } from "./settings.js?v=f55b72a0de";
import { S, game, lockedPieces } from "./current-game.js?v=f55b72a0de";
import { ui } from "./ui.js?v=f55b72a0de";
import { camera, canvas, cellToWorld, key, renderer, scene, spot, toScreen } from "./scene.js?v=f55b72a0de";
import { freeArea, orbit, orbitHome, updateCamera } from "./camera.js?v=f55b72a0de";
import { rotQuat } from "./piece-view.js?v=f55b72a0de";
import { viewOf, views } from "./views.js?v=f55b72a0de";
import { THUMB_LABEL, thumbKey } from "./thumbs.js?v=f55b72a0de";
import { trayCards } from "./selection.js?v=f55b72a0de";
import { placeLayout, restart, start } from "./restart.js?v=f55b72a0de";
import { challenge, laidSet, preview, previewOpen } from "./challenge.js?v=f55b72a0de";
import { next } from "./next-game.js?v=f55b72a0de";
import { BASE, BX, BY, BZ, addView, blankLayer, checkPhoto, cubeAt, cubeCorners, cubes, detectPhoto, drawLayers, drawPhoto, lay, layers, loadPhoto, pc, photo, photoChanged, rebuildFromViews, view, viewCamera } from "./photo-import.js?v=f55b72a0de";
import { overlapGroup } from "./overlap.js?v=f55b72a0de";
import { emptyCubes } from "./screen-options.js?v=f55b72a0de";
import { gridAxes } from "./moves.js?v=f55b72a0de";
import { hint, hintGroup, hintSeq } from "./hints.js?v=f55b72a0de";
import { hitPiece, pieceOfHit } from "./canvas-pointer.js?v=f55b72a0de";
import { axisOption, len2, moveOptions, turnOptions } from "./gesture-options.js?v=f55b72a0de";
import { guideG } from "./arrows.js?v=f55b72a0de";
import { zones } from "./zones.js?v=f55b72a0de";
import { grabZone, screenOf } from "./drag.js?v=f55b72a0de";
import { outBy } from "./move-follow.js?v=f55b72a0de";
import { axisInHand, axisMode, axisShown } from "./axis-moves.js?v=f55b72a0de";
import { onVisitor, sendAway, visitorMiddle, visitorNow, visitorSeen, waited } from "./visitor.js?v=f55b72a0de";
import { restFrames } from "./frame.js?v=f55b72a0de";
import { state } from "./state.js?v=f55b72a0de";
// for the browser test: put the shown piece where the hint says
/** A piece by name (the tests name them). */
const pieceNamed = (name) => game.pieces.find((q) => q.name === name);
/** How well the figure drawn with photo i's camera covers its pieces' patch (-1: no camera or patch). */
function fitScore(i) {
    const v = photo.views[i], c = viewCamera(v), m = pieceMask(v.data, 160);
    return c && m ? overlap(m, cubeCorners.map((cs) => outline(cs.map(c.project)))) : -1;
}
const kuedroTest = {
    /** A new game on the same figure (what «Gioca ancora» / «Da vuoto» does). */
    restart: () => restart(),
    /** Puts a piece on the board in the figure (a piece from the tray goes round it): game.placeInFigure. */
    inFigure: (name) => { const p = pieceNamed(name); game.toTray(p); game.placeInFigure(p); },
    piece: (name) => { const p = pieceNamed(name); return { pos: p.pos.slice(), rot: p.rot, onBoard: p.onBoard, state: p.state }; },
    onBoard: () => game.pieces.filter((p) => p.onBoard).map((p) => p.name + ":" + p.pos + ":" + p.rot).join("|"),
    /** Where a piece's middle is on the screen (pixels). */
    screen: (name) => screenOf(pieceNamed(name)),
    /** The grid axes the view gives: right, up and away. */
    viewAxes: () => gridAxes(),
    controls: () => state.controlsMode,
    /** «SketchUp»: moving, turning or still. */
    axisMode: () => axisMode(),
    /** The axis in hand, its way on the screen for a move and what its line says (null: no line shown). */
    axis: () => {
        const now = state.selected && axisInHand(state.selected);
        if (!state.selected || !now)
            return null;
        const { axis, v, len } = axisOption(state.selected, now);
        return { axis, x: v.x / len2(v), y: v.y / len2(v), len, says: axisShown() };
    },
    zone: (name, x, y) => grabZone(pieceNamed(name), x, y),
    /** The turns and moves offered for a piece grabbed at (x, y): their screen directions. */
    options: (name, x, y) => {
        const piece = pieceNamed(name);
        const dir = (o) => ({ axis: o.axis, x: o.v.x / len2(o.v), y: o.v.y / len2(o.v), len: o.len });
        return { moves: moveOptions(piece).map(dir), turns: turnOptions(piece, x, y).map(dir) };
    },
    guide: () => [...guideG.children].map((el) => el.getAttribute("class") ?? "").filter((c) => !c.startsWith("head")),
    /** What the zones layer shows: the zones (on) or not, the zone under the pointer, and the held point. */
    zones: () => {
        const dot = find(zones, ".grab-dot");
        return { on: zones.classList.contains("on"), active: zones.dataset.active || "", held: zones.classList.contains("on") && dot.style.display !== "none" ? { x: Number(dot.getAttribute("cx")), y: Number(dot.getAttribute("cy")) } : null };
    },
    /** Turns the view to one of a few set places (-1: back home). */
    view: (k) => {
        if (k < 0) {
            orbit.theta = orbitHome.theta;
            orbit.phi = orbitHome.phi;
            return;
        }
        orbit.theta = orbitHome.theta + k * 0.9;
        orbit.phi = 0.25 + (k % 3) * 0.45;
    },
    /** The piece under (x, y), by name. */
    at: (x, y) => { const h = hitPiece(x, y); return h ? pieceOfHit(h).name : null; },
    /** How the piece shows against how it is in the game: the angle (degrees) and the distance (cells) between. */
    lag: (name) => {
        const v = viewOf(pieceNamed(name));
        return { angle: THREE.MathUtils.radToDeg(v.group.quaternion.angleTo(rotQuat[v.piece.rot])), dist: v.group.position.distanceTo(cellToWorld(v.piece.pos)) / S };
    },
    /** The cells held by two pieces, and whether they are shown. */
    overlaps: () => ({ cells: game.sharedCells().length, shown: overlapGroup.visible }),
    /** The 24 rotation matrices, to tell how far a piece turned. */
    rotations: () => ROTATIONS,
    hint: () => hint && hintGroup.visible && {
        seq: hintSeq, piece: hint.piece.name, ...hint.cands[hint.at],
        there: hint.piece.onBoard && hint.piece.worldCells().map(String).sort().join("|") === hint.cands[hint.at].k,
    },
    /** The stored solution on the board but for these pieces (by name). */
    layStored: (except = []) => placeLayout(challengeFrom(game, game.goal.solution, 0).placed.filter((s) => !except.includes(s.piece.name))),
    /**
     * Everything at rest: the pieces on the board arrived where they go and the camera done easing to its
     * band. Screen positions read before that move on: a test aims only once this is true, whatever the
     * frame rate (frames are few on a busy machine, so a short wait proves nothing).
     */
    settled: () => restFrames >= 2,
    /** Puts a piece at a cell and turn, as a move would (it stays selected if it was). */
    put: (name, pos, rot) => { const p = pieceNamed(name); p.pos = pos.slice(); p.rot = rot; p.onBoard = true; game.emit(); },
    /** The cat: what it is doing, and as if the player had made no move for some seconds. */
    cat: () => ({ ...visitorNow(), at: toScreen(visitorMiddle()) }),
    catSeen: visitorSeen, onCat: onVisitor,
    waited: (seconds) => waited(seconds),
    sendAway: () => sendAway(),
    dead: () => (state.deadPiece ? state.deadPiece.name : null),
    /** The piece's answer going on, and how far it is drawn from its place (cells). */
    reaction: (name) => {
        const v = viewOf(pieceNamed(name)), middle = v.thumbMesh.position.clone().negate();
        return v.reaction && { kind: v.reaction.kind, mark: v.reaction.mark.textContent, moved: v.body.localToWorld(middle.clone()).distanceTo(v.group.localToWorld(middle)) / S };
    },
    gapOf: (name) => viewOf(pieceNamed(name)).gap / S,
    bevelOf: (name) => viewOf(pieceNamed(name)).material.userData.bevel.value,
    /** What the board shows of the figure: the see-through figure, the floor grid, the empty cubes drawn. */
    board: () => ({ ghost: !!scene.getObjectByName("targetGhost")?.visible, grid: !!scene.getObjectByName("floorGrid")?.visible,
        cubes: emptyCubes.visible && emptyCubes.geometry ? emptyCubes.geometry.attributes.position.count / 24 : 0 }),
    profile: () => (profile ? { name: profile.name, panel: profile.panel, reduced, admin: ADMIN } : { reduced, admin: ADMIN }),
    roundOf: (name) => viewOf(pieceNamed(name)).material.userData.round.value,
    /** The camera's state, to tell what went wrong when a test fails. */
    cam: () => ({ shift: orbit.shift, shiftX: orbit.shiftX, dist: orbit.dist, phi: orbit.phi, theta: orbit.theta, zoom: orbit.zoom, fa: freeArea(), w: window.innerWidth, h: window.innerHeight }),
    /** The pieces laid when this game started. */
    start: () => start.steps.map((s) => s.piece.name).sort(),
    /** The solution prepared for the next game (null: not ready, or no other one). */
    next: () => next.play && { solution: next.play.sol, source: next.play.source },
    holes: () => ui.holes.dataset.cells ? ui.holes.dataset.cells.split("|") : [],
    locked: () => [...lockedPieces].filter((p) => p.onBoard).map((p) => p.name).sort(),
    flying: () => views.filter((v) => v.piece.onBoard && v.flying).length,
    /** The pieces on their way back to the tray. */
    returning: () => views.filter((v) => !v.piece.onBoard && v.flying).map((v) => v.piece.name),
    /** One step of a piece's flight from (or to) its card: how far, in px, it is drawn from the middle of the card's picture. */
    offCard: (name) => {
        const v = viewOf(pieceNamed(name)), r = trayCards[v.piece.index].el.getBoundingClientRect();
        const c = toScreen(v.group.localToWorld(v.thumbMesh.position.clone().negate()));
        return { visible: v.group.visible, inTray: v.inTray, scale: v.group.scale.x, px: Math.hypot(c.x - (r.left + r.width / 2), c.y - (r.top + (r.height - THUMB_LABEL) / 2)) };
    },
    geometryGap: (name) => { const v = viewOf(pieceNamed(name)); v.mesh.geometry.computeBoundingBox(); return v.mesh.geometry.boundingBox.getSize(new THREE.Vector3()).toArray(); },
    /** The shadow floor must not hide what goes below it: no depth written, drawn before the pieces. */
    floorDepth: () => { const f = scene.getObjectByName("shadowFloor"); return { depthWrite: f.material.depthWrite, renderOrder: f.renderOrder }; },
    settings: () => ({ ...settings, shadowMap: renderer.shadowMap.enabled, floor: !!scene.getObjectByName("shadowFloor")?.visible,
        clear: "#" + renderer.getClearColor(new THREE.Color()).getHexString() }),
    /** The pieces on the board with a part of the figure's print, by name. */
    printed: () => views.filter((v) => v.print.meshes.length).map((v) => (v.piece.isJolly ? "J" : v.piece.name)),
    /** Whether a piece's print is appearing, shining. */
    shining: (name) => !!viewOf(pieceNamed(name)).print.shine,
    /** Whether the square piece shows its own logo. */
    logoShown: () => views.some((v) => v.logos.some((d) => d.visible)),
    /** The colour of the Kuedro logo on the square piece. */
    logoColor: () => "#" + logoMaterial().color.getHexString(),
    /** The lamps now: the board's key light, the cards' one (intensity and colour). */
    lamps: () => [key ?? spot, thumbKey].map((l) => ({ intensity: l.intensity, color: "#" + l.color.getHexString() })),
    hintCount: () => hintSeq,
    /** The scene drawn now as a picture, and where the figure's base corners are on it (a photo at an angle). */
    snapshot: () => {
        // the scene at rest: pieces still flying in and the camera still easing would make the picture depend on
        // the frame rate (a slow machine draws fewer frames in the same time)
        updateCamera(10);
        for (const v of views)
            v.update(10, v.piece === state.selected, false); // not solved: its pulse of light would change the picture
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
        renderer.clear();
        renderer.render(scene, camera);
        const url = canvas.toDataURL("image/png");
        const kx = canvas.width / window.innerWidth;
        const corners = BASE.map(([X, Z]) => { const s = toScreen(cellToWorld([BX - 0.5 + X, BY - 0.5, BZ - 0.5 + Z])); return [s.x * kx, s.y * kx]; });
        return { url, corners };
    },
    preview: () => ({ open: previewOpen(), busy: preview.busy, index: preview.index, total: preview.total, source: preview.source, placed: challenge.placed,
        jollyForm: preview.jollyForm, laid: [...laidSet()].map((i) => game.pieces[i].name).sort(), solution: preview.sol, error: preview.error }),
    challenge: () => ({ on: challenge.on, busy: challenge.busy, where: challenge.where, index: challenge.last, missing: challenge.missing, jollyForm: challenge.jollyForm ?? null,
        allowed: game.jolly && game.jolly.allowed ? [...game.jolly.allowed] : null, solution: game.goal && game.goal.solution }),
    photo: {
        load: (url) => loadPhoto(url),
        addView: (url) => addView(url),
        allCells: () => game.targetCells.map((c) => c.join()),
        fitScore,
        trueScore: (i, corners) => {
            const v = photo.views[i], keep = [v.corners, v.turn];
            v.corners = corners;
            v.turn = 0;
            const sc = fitScore(i);
            v.corners = keep[0];
            v.turn = keep[1];
            return sc;
        },
        viewInfo: (i) => ({ corners: photo.views[i].corners, turn: photo.views[i].turn }),
        layerInfo: () => ({ corners: lay().corners, turn: lay().turn }),
        viewCorners: (i, c) => { photo.views[i].corners = c; photo.views[i].turn = 0; rebuildFromViews(); },
        corners: (c) => { lay().corners = c; lay().turn = 0; detectPhoto(); },
        layer: (i) => { photo.at = i; if (!lay().img)
            blankLayer(lay()); drawLayers(); drawPhoto(); return layers.length; },
        filled: () => [...photo.filled].sort(),
        // where on the page the dot of a cube is, in the photo shown (only if a tap there hits that cube)
        dotOf: (k) => {
            const v = view(), cam = v && viewCamera(v), c = cubes.find((t) => t.key === k);
            const q = cam && c && cam.project([c.at[0] + 0.5, c.at[1] + 0.5, c.at[2] + 0.5]);
            if (!q || !v || cubeAt(v, q[0], q[1]) !== k)
                return null;
            const r = pc.getBoundingClientRect();
            return { x: r.left + q[0] * photo.scale * (r.width / pc.width), y: r.top + q[1] * photo.scale * (r.height / pc.height) };
        },
        setFilled: (keys, maybe = []) => { photo.filled = new Set(keys); photo.maybe = new Set(maybe); photoChanged(); drawLayers(); drawPhoto(); },
        maybe: () => [...photo.maybe].sort(),
        check: () => checkPhoto(),
        verdict: () => photo.verdict,
        layouts: () => photo.layouts.length,
        placed: () => game.pieces.filter((p) => p.onBoard).flatMap((p) => p.worldCells().map((c) => c.join())).sort(),
    },
    outBy: (name) => { const p = pieceNamed(name); return p && p.onBoard ? outBy(p) : null; },
    placeHint: () => {
        if (!hint || !hintGroup.visible)
            return false;
        const p = hint.piece, c = hint.cands[hint.at];
        p.pos = c.pos.slice();
        p.rot = c.rot;
        p.onBoard = true;
        game.emit();
        return true;
    },
};
window.kuedroTest = kuedroTest;
