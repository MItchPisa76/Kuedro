// The visitors (../visitors/: the cat) in the game: when one comes, what it finds, how it is sent away.
// How they move: ../visitor.ts.
import * as THREE from "../../vendor/three.module.min.js?v=f266e5d34c";
import { Visitor, VISITOR, modeOf, preyOf, push, repair, scatter } from "../visitor.js?v=f266e5d34c";
import { VISITORS } from "../visitors/index.js?v=f266e5d34c";
import { applySnapshot } from "../history.js?v=f266e5d34c";
import { byName, settings } from "./settings.js?v=f266e5d34c";
import { S, game, isLocked } from "./current-game.js?v=f266e5d34c";
import { stillMQ, toast } from "./ui.js?v=f266e5d34c";
import { boardSize, camera, canvas, cellToWorld, scene, toScreen } from "./scene.js?v=f266e5d34c";
import { freeArea, orbit } from "./camera.js?v=f266e5d34c";
import { viewOf, views } from "./views.js?v=f266e5d34c";
import { parkScore } from "./selection.js?v=f266e5d34c";
import { clearHint } from "./hints.js?v=f266e5d34c";
import { history } from "./undo.js?v=f266e5d34c";
import { menuOpen } from "./keyboard.js?v=f266e5d34c";
import { hitPiece, raycaster } from "./canvas-pointer.js?v=f266e5d34c";
import { state } from "./state.js?v=f266e5d34c";
const bodies = new Map(); // each made at its first visit
let visit = null;
let idle = 0, pressed = false; // idle: seconds since the player's last move
let still = 0; // seconds since the player did anything, a turn of the view too
let came = false; // since the player's last move: it comes once for each wait
let own = false; // the change of the game going on is the visitor's, not the player's
const FLOOR = -boardSize.y / 2;
const spared = (p) => isLocked(p) || p === state.selected;
const prey = () => preyOf(game, spared);
const byVisitor = (change) => { own = true; try {
    change();
}
finally {
    own = false;
} };
/** What a visitor is set to do: whether it comes, after how long, its mode, whether it stays near, whether the damage stays. */
const setting = (p, k) => byName(settings)[p.settings[k]];
/** The game as the visitor sees it, from the side of the screen as it is now. */
function look(mode) {
    const size = S * (0.6 + 0.33 * Math.max(...game.dims)), near = Math.hypot(boardSize.x, boardSize.z) / 2 + size * 0.6;
    // out of sight: half the width seen at the figure, and its own length
    const seen = orbit.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
    const side = Math.random() < 0.5 ? 1 : -1;
    return {
        size, near, far: Math.max(seen * 1.3, near) + size * 1.5, way: [Math.cos(orbit.theta) * side, -Math.sin(orbit.theta) * side],
        top() {
            const tops = prey().flatMap((piece) => piece.worldCells().map((c) => ({ piece, w: cellToWorld(c) })));
            const best = tops.sort((a, b) => b.w.y - a.w.y || Math.hypot(a.w.x, a.w.z) - Math.hypot(b.w.x, b.w.z))[0];
            return best ? { piece: best.piece, at: [best.w.x, best.w.y + S / 2 - FLOOR, best.w.z] } : null;
        },
        loose() {
            return game.pieces.filter((p) => p.onBoard && p.state !== "ok" && !spared(p)).map((piece) => {
                const cells = piece.worldCells().map((c) => cellToWorld(c)), at = cells.reduce((s, w) => s.add(w), new THREE.Vector3()).divideScalar(cells.length);
                return { piece, at: [at.x, 0, at.z] };
            });
        },
        clear: () => !game.pieces.some((p) => p.onBoard && p.state === "ok"),
        hit: (n, stand) => strike(mode(), n, stand),
        tease(p) {
            if (!p.onBoard || p.state === "ok" || spared(p))
                return;
            const v = mode();
            if (still >= VISITOR.quiet)
                act(v, () => [push(game, p)]);
            if (p.onBoard)
                viewOf(p).react(v.plugin.reactions.play);
        },
        stays: () => !!setting(mode().plugin, "stays"),
        nook: () => nook(size),
        quiet: () => still >= VISITOR.quiet,
        again: () => mode().touchedSince && idle >= Number(setting(mode().plugin, "after")) && prey().length > 0,
    };
}
/** A place on the floor near the figure to sit in: in sight, off the pieces, before the figure rather than behind it. */
function nook(size) {
    const taken = game.pieces.filter((p) => p.onBoard).flatMap((p) => p.worldCells()).map((c) => cellToWorld(c));
    const area = freeArea(), right = new THREE.Vector3(Math.cos(orbit.theta), 0, -Math.sin(orbit.theta)).multiplyScalar(size * 0.45);
    const half = Math.hypot(boardSize.x, boardSize.z) / 2;
    let best = [0, 0, 0], least = Infinity;
    for (let i = 0; i < 24; i++)
        for (const far of [0, 0.35, 0.6, 0.85, 1.1]) {
            const a = (i / 24) * Math.PI * 2, r = far * half + (far ? size * 0.5 : 0), at = new THREE.Vector3(r * Math.cos(a), FLOOR, r * Math.sin(a));
            // how much of it is off the free part of the screen (px), and on the pieces (cells)
            const points = [right, right.clone().negate(), new THREE.Vector3(0, size, 0), new THREE.Vector3()].map((d) => toScreen(at.clone().add(d)));
            const off = points.reduce((s, q) => s + Math.max(0, area.left - q.x, q.x - area.right) + Math.max(0, area.top - q.y, q.y - area.bottom), 0);
            const on = taken.filter((w) => Math.hypot(w.x - at.x, w.z - at.z) < size * 0.4 + S / 2).length;
            const behind = Math.max(0, -(at.x * Math.sin(orbit.theta) + at.z * Math.cos(orbit.theta))) / S;
            const cost = off * 2 + on * 60 + behind * 15 + r / S;
            if (cost < least) {
                least = cost;
                best = [at.x, 0, at.z];
            }
        }
    return best;
}
function come(plugin) {
    let body = bodies.get(plugin.id);
    if (!body) {
        body = plugin.body();
        bodies.set(plugin.id, body);
        scene.add(body.group);
    }
    const world = look(() => visit);
    const pick = () => { const m = modeOf(plugin, String(setting(plugin, "mode"))); visit.mode = m.id; return m; };
    body.group.scale.setScalar(world.size);
    visit = { plugin, who: new Visitor(world, pick), body, mode: "", damage: [], touched: false, touchedSince: false, games: state.games };
}
/** Something it does to the pieces; what it does with no move of the player in between is one step of «Annulla». */
function act(v, change) {
    let hit = [];
    const first = !v.damage.length, run = () => byVisitor(() => { hit = change(); });
    if (first || v.touchedSince)
        run();
    else
        history.join(run);
    if (!hit.length)
        return hit;
    v.touchedSince = false;
    if (first)
        v.touched = false;
    for (const d of hit) {
        // a piece out of its place already: what counts is where it was before
        const before = v.damage.find((x) => x.piece === d.piece), placed = game.fits(d.piece, d.pos, d.rot, new Map());
        if (before && !placed)
            before.inTray = d.inTray;
        else
            v.damage = [...v.damage.filter((x) => x !== before), d];
    }
    clearHint();
    return hit;
}
function strike(v, n, stand) {
    const pieces = prey().sort((a, b) => Number(b === stand) - Number(a === stand)), first = !v.damage.length;
    const hit = act(v, () => scatter(game, pieces, n, parkScore));
    if (!hit.length)
        return;
    for (const { piece } of hit)
        if (piece.onBoard)
            viewOf(piece).toss(v.plugin.reactions.hit);
    if (first)
        toast(setting(v.plugin, "permanent") ? v.plugin.says.hitForGood : v.plugin.says.hit, 5000);
}
/** The figure as it was before the visit; what the player has done meanwhile stays. */
function putBack(v) {
    if (!v.damage.length)
        return;
    let back = true;
    if (!v.touched) {
        // nothing but its blows since then: as if it had never come
        const step = history.undo();
        if (step)
            byVisitor(() => { for (const i of applySnapshot(game, step.board))
                views[i].rebuild(); game.emit(); });
    }
    else
        byVisitor(() => { back = repair(game, v.damage, spared) > 0; });
    v.damage = [];
    clearHint();
    if (back)
        toast(v.plugin.says.putBack, 3200);
}
/** Sent away, before or after it has done something. */
function shoo(v) {
    if (v.who.fled)
        return;
    v.who.flee();
    if (!setting(v.plugin, "permanent"))
        putBack(v);
}
function show({ who: { pose }, body }, now) {
    body.group.visible = true;
    body.group.position.set(pose.at[0], pose.at[1] + FLOOR, pose.at[2]);
    // partly turned to the player, when it looks at them
    const toCamera = Math.atan2(-camera.position.z, camera.position.x) - pose.yaw;
    body.group.rotation.y = pose.yaw + Math.atan2(Math.sin(toCamera), Math.cos(toCamera)) * 0.6 * pose.turn;
    body.pose(pose, now / 1000);
}
let last = performance.now();
/** Every frame: counts the wait, and moves the visitor when one is here. */
export function visitorFrame(now) {
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000)); // a page left in the background does not count
    last = now;
    idle += dt;
    still += dt;
    if (visit) {
        if (visit.games !== state.games)
            Object.assign(visit, { games: state.games, damage: [], touched: false, touchedSince: true }); // another game
        if (!setting(visit.plugin, "on") || game.solved)
            visit.who.flee();
        else if (menuOpen()) {
            if (visit.damage.length)
                return;
            shoo(visit);
        } // a menu: it waits, or goes if it has just come
        if (!visit.who.step(dt, pressed)) {
            visit.body.group.visible = false;
            visit = null;
            idle = 0;
            return;
        }
        show(visit, now);
        return;
    }
    const on = VISITORS.filter((p) => setting(p, "on"));
    if (!on.length || came || game.solved || menuOpen()) {
        idle = 0;
        return;
    }
    const ready = on.filter((p) => idle >= Number(setting(p, "after")));
    if (!ready.length || pressed || state.drag || stillMQ.matches || !prey().length)
        return;
    came = true;
    come(ready[Math.floor(Math.random() * ready.length)]);
}
game.onChange(() => {
    if (own)
        return;
    idle = still = 0;
    came = false;
    if (!visit)
        return;
    if (visit.damage.length)
        visit.touched = visit.touchedSince = true;
    else
        shoo(visit);
});
/** Whether a touch on the scene is on the visitor (and not on a piece before it). */
function onIt(e, { body }) {
    if (!body.group.visible || e.target !== canvas)
        return false;
    const piece = hitPiece(e.clientX, e.clientY); // aims the ray too
    const it = raycaster.intersectObject(body.group, true)[0];
    return !!it && (!piece || it.distance < piece.distance);
}
window.addEventListener("pointerdown", (e) => {
    still = 0;
    if (visit && !visit.who.fled && !menuOpen()) {
        // before its first blow any touch sends it away; then only one on the visitor, which is for nothing else
        if (onIt(e, visit)) {
            e.stopPropagation();
            shoo(visit);
            return;
        }
        if (!visit.damage.length)
            shoo(visit);
    }
    pressed = true;
}, true);
for (const ev of ["pointerup", "pointercancel"])
    window.addEventListener(ev, () => { pressed = false; }, true);
/** For the tests: what the visitor is doing and a wait already gone by. */
export const visitorNow = () => ({ here: !!visit, who: visit?.plugin.id ?? null, mode: visit?.mode ?? null, struck: !!visit?.damage.length, hit: visit?.damage.length ?? 0, fled: !!visit?.who.fled,
    visible: !!visit?.body.group.visible, resting: Math.max(visit?.who.pose.groom ?? 0, visit?.who.pose.rest ?? 0) > 0.5, modes: VISITORS[0].modes.map((m) => m.id) });
export const waited = (seconds) => { idle = still = seconds; };
export const sendAway = () => { if (visit)
    shoo(visit); };
/** The middle of its body, in the world. */
export const visitorMiddle = () => visit?.body.group.localToWorld(new THREE.Vector3(0, 0.5, 0)) ?? new THREE.Vector3();
