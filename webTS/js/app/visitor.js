// The visitors (../visitors/: the cat) in the game: when one comes, what it finds, how it is sent away.
// How they move: ../visitor.ts.
import * as THREE from "../../vendor/three.module.min.js?v=2577317689";
import { Visitor, VISITOR, modeOf, preyOf, push, repair, scatter } from "../visitor.js?v=2577317689";
import { VISITORS } from "../visitors/index.js?v=2577317689";
import { applySnapshot } from "../history.js?v=2577317689";
import { t } from "./language.js?v=2577317689";
import { byName, settings } from "./settings.js?v=2577317689";
import { S, game, isLocked } from "./current-game.js?v=2577317689";
import { stillMQ, toast } from "./ui.js?v=2577317689";
import { boardSize, camera, canvas, scene, toScreen } from "./scene.js?v=2577317689";
import { orbit } from "./camera.js?v=2577317689";
import { viewOf, views } from "./views.js?v=2577317689";
import { parkScore } from "./selection.js?v=2577317689";
import { clearHint } from "./hints.js?v=2577317689";
import { history } from "./undo.js?v=2577317689";
import { menuOpen } from "./keyboard.js?v=2577317689";
import { hitPiece, raycaster } from "./canvas-pointer.js?v=2577317689";
import { state } from "./state.js?v=2577317689";
import { provide } from "./links.js?v=2577317689";
import { FLOOR, apart, gapTo, landing, nook, onFloor, reachOne } from "./visitor-places.js?v=2577317689";
const bodies = new Map(); // each made at its first visit
let visit = null;
let idle = 0, pressed = false; // idle: seconds since the player's last move
let still = 0; // seconds since the player did anything, a turn of the view too
let came = false; // since the player's last move: it comes once for each wait
let own = false; // the change of the game going on is the visitor's, not the player's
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
        size, near, height: boardSize.y, far: Math.max(seen * 1.3, near) + size * 1.5, way: [Math.cos(orbit.theta) * side, -Math.sin(orbit.theta) * side],
        target: () => reachOne(prey(), size),
        toy(but) {
            const all = game.pieces.filter((p) => p.onBoard && p.state !== "ok" && !spared(p)), others = all.filter((p) => p !== but);
            return reachOne(others.length ? others : all, size);
        },
        clear: () => !game.pieces.some((p) => p.onBoard && p.state === "ok"),
        hit: (n, piece, stand) => strike(mode(), n, piece, stand),
        scratch: (p) => { if (p.onBoard && !spared(p))
            viewOf(p).react(mode().plugin.reactions.scratch); },
        tease(p) {
            if (!p.onBoard || p.state === "ok" || spared(p))
                return;
            const v = mode();
            noteGap(v, p);
            if (still >= VISITOR.quiet)
                act(v, () => [push(game, p)]);
            if (p.onBoard)
                viewOf(p).react(v.plugin.reactions.play);
        },
        stays: () => !!setting(mode().plugin, "stays"),
        nook: () => nook(size),
        pointer: () => onFloor(pointer.x, pointer.y),
        facing: () => nook(size, onFloor(pointer.x, pointer.y)),
        hiss: () => toast(t(mode().plugin.says.hiss), 2200),
        quiet: () => still >= VISITOR.quiet,
        again: () => mode().touchedSince && idle >= Number(setting(mode().plugin, "after")) && prey().length > 0,
    };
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
    visit = { plugin, who: new Visitor(world, pick), body, mode: "", damage: [], touched: false, touchedSince: false, games: state.games, gaps: [] };
}
const noteGap = (v, p) => { v.gaps.push(gapTo(p, v.who.pose.at) / v.who.world.size); };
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
/** A blow on this piece: it flies, and up to n in all with it, the nearest first; the one it stands on last. */
function strike(v, n, piece, stand) {
    const all = prey(), first = !v.damage.length;
    if (!all.includes(piece))
        return; // the player has taken it meanwhile
    noteGap(v, piece);
    const far = (p) => (p === piece ? -1 : p === stand ? Infinity : apart(p, piece));
    const hit = act(v, () => scatter(game, all.map((p) => ({ p, d: far(p) })).sort((a, b) => a.d - b.d).map(({ p }) => p), n, parkScore, Math.random, n === 1 ? VISITOR.take : 0));
    if (!hit.length)
        return;
    for (const { piece } of hit)
        if (piece.onBoard)
            viewOf(piece).toss(v.plugin.reactions.hit);
    if (first)
        toast(t(setting(v.plugin, "permanent") ? v.plugin.says.hitForGood : v.plugin.says.hit), 5000);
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
        toast(t(v.plugin.says.putBack), 3200);
}
/** Sent away, before or after it has done something: it will come back to hiss. */
function shoo(v) {
    if (v.who.fled)
        return;
    v.who.flee(true);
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
            visit.who.flee();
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
function onIt(x, y, { body }) {
    if (!body.group.visible)
        return false;
    const piece = hitPiece(x, y); // aims the ray too
    const it = raycaster.intersectObject(body.group, true)[0];
    return !!it && (!piece || it.distance < piece.distance);
}
/** Whether the visitor is at this point of the screen: a touch there is not for the piece behind it (canvas-pointer.ts). */
export const onVisitor = (x, y) => !!visit && onIt(x, y, visit);
/** A tap on it, not a drag that turns the view, sends it away; while it is back to hiss, for good. */
export function tapVisitor(x, y) {
    if (!visit || !onIt(x, y, visit))
        return false;
    if (visit.who.fled)
        visit.who.flee();
    else
        shoo(visit);
    return true;
}
/** A click on the scene off the visitor: far from it, an ambush on that point; near, it hisses at it. The click does its own work all the same. */
function clickedNear(x, y) {
    if (!visit || visit.who.fled || onIt(x, y, visit))
        return;
    const { who, body } = visit, hit = hitPiece(x, y)?.point;
    const point = hit ? [hit.x, hit.y - FLOOR, hit.z] : onFloor(x, y);
    // near: as the player sees it, within its length
    const middle = toScreen(visitorMiddle()), feet = toScreen(body.group.position.clone()), tall = 2 * Math.hypot(middle.x - feet.x, middle.y - feet.y);
    if (Math.hypot(middle.x - x, middle.y - y) < tall * 1.6)
        who.spit(point);
    else {
        const to = landing(point, who.pose.at, who.world.size);
        who.pounce(to.at, to.point);
    }
}
let press = null; // on the scene: a click, if it ends near here and soon
window.addEventListener("pointerdown", (e) => { press = e.target === canvas && e.isPrimary && !menuOpen() ? { x: e.clientX, y: e.clientY, at: performance.now() } : null; }, true);
window.addEventListener("pointerup", (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 10 && performance.now() - press.at < 600)
        clickedNear(e.clientX, e.clientY);
    press = null;
}, true);
const pointer = { x: window.innerWidth / 2, y: window.innerHeight }; // the last place of the mouse, or of a finger
for (const ev of ["pointerdown", "pointermove"])
    window.addEventListener(ev, (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { capture: true, passive: true });
window.addEventListener("pointerdown", () => { still = 0; pressed = true; }, true);
for (const ev of ["pointerup", "pointercancel"])
    window.addEventListener(ev, () => { pressed = false; }, true);
/** For the tests: what the visitor is doing and a wait already gone by. */
export const visitorNow = () => ({ here: !!visit, who: visit?.plugin.id ?? null, mode: visit?.mode ?? null, struck: !!visit?.damage.length, hit: visit?.damage.length ?? 0, gaps: visit?.gaps ?? [], fled: !!visit?.who.fled, hissing: (visit?.who.pose.hiss ?? 0) > 0.5, lurking: (visit?.who.pose.crouch ?? 0) > 1.2,
    visible: !!visit?.body.group.visible, resting: Math.max(visit?.who.pose.groom ?? 0, visit?.who.pose.rest ?? 0) > 0.5, modes: VISITORS[0].modes.map((m) => m.id) });
export const waited = (seconds) => { idle = still = seconds; };
export const sendAway = () => { if (visit)
    shoo(visit); };
/** The middle of its body, in the world. */
export const visitorMiddle = () => visit?.body.group.localToWorld(new THREE.Vector3(0, 0.5, 0)) ?? new THREE.Vector3();
/** A point of the screen where it is seen, and so can be touched; null when the pieces hide it. */
export function visitorSeen() {
    if (!visit)
        return null;
    const { x, y } = toScreen(visitorMiddle());
    for (let r = 0; r <= 60; r += 10)
        for (let a = 0; a < 12; a++) {
            const at = { x: x + r * Math.cos(a * Math.PI / 6), y: y + r * Math.sin(a * Math.PI / 6) };
            if (document.elementFromPoint(at.x, at.y) === canvas && onIt(at.x, at.y, visit))
                return at;
        }
    return null;
}
provide({ onVisitor, tapVisitor });
