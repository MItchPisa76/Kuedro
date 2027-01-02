// The two sticks on the screen (⚙ «Plugin», setting `sticks`; what a stick does: ../sticks.ts). They are there with a piece
// in hand, whatever the way of moving: pushed towards a side, the piece goes, or its front turns, that way on the
// screen. The ways are the ones of the gestures (gesture-options.ts) and the spokes show them as the view has them.
// To drive them with something else (a gamepad) it is enough to call push() and release() of SIDES' sticks.
import { find } from "../dom.js?v=2577317689";
import { PACE, Stick } from "../sticks.js?v=2577317689";
import { msg, t } from "./language.js?v=2577317689";
import { settings } from "./settings.js?v=2577317689";
import { game, isLocked } from "./current-game.js?v=2577317689";
import { ui } from "./ui.js?v=2577317689";
import { hasTouch } from "./controls.js?v=2577317689";
import { viewOf } from "./views.js?v=2577317689";
import { turnPiece } from "./moves.js?v=2577317689";
import { menuOpen } from "./keyboard.js?v=2577317689";
import { closest, len2, moveOptions, turnOptions } from "./gesture-options.js?v=2577317689";
import { screenOf } from "./drag.js?v=2577317689";
import { tooFar } from "./move-follow.js?v=2577317689";
import { state } from "./state.js?v=2577317689";
import { later, provide } from "./links.js?v=2577317689";
const STICKY = 0.1; // the way in hand is kept unless another is closer to the push by this much (cosine)
/** The two sticks: the ways each has for a piece, and a step of it. */
const KINDS = [
    {
        kind: "move", label: msg("MUOVI"), name: msg("Stick che sposta il pezzo"),
        ways: (p) => moveOptions(p),
        go(p, { axis, sign }) {
            const way = axis.map((v) => v * sign);
            if (!tooFar(p, way))
                game.move(p, way); // held, it must not throw the piece back to the tray
        },
    },
    {
        kind: "turn", label: msg("RUOTA"), name: msg("Stick che ruota il pezzo"),
        // as taken in its middle: the side toward the player follows the stick
        ways: (p) => { const c = screenOf(p); return turnOptions(p, c.x, c.y); },
        go(p, { axis, sign, o }) { turnPiece(p, axis.map((v) => v * sign), o.arcs.find((a) => a.sign === sign).quarters); },
    },
];
const box = document.createElement("div");
box.id = "sticks";
box.className = "sticks";
ui.controls.after(box);
const SIDES = KINDS.map((k) => {
    const el = document.createElement("div");
    el.className = "stick stick--" + k.kind;
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", t(k.name));
    el.innerHTML = `<svg viewBox="-50 -50 100 100"></svg><div class="stick__knob"></div>`;
    find(el, ".stick__knob").textContent = t(k.label);
    box.append(el);
    return { ...k, el, svg: find(el, "svg"), knob: find(el, ".stick__knob"), stick: new Stick(PACE[k.kind]), finger: null, drawn: "" };
});
/** The piece the sticks work on now. */
function inHand() {
    const p = state.selected;
    return p && p.onBoard && !isLocked(p) && !viewOf(p).flying && !state.drag && !game.solved && !menuOpen() ? p : null;
}
/** The way on offer closest to the push; the one in hand as long as it is about as close. */
function pick(options, x, y, now) {
    const best = closest(options, x, y);
    const kept = now && options.find((o) => o.axis.join() === now.axis.join());
    const way = ({ o, sign }) => ({ axis: o.axis, sign, o });
    if (kept) {
        const cos = (now.sign * (kept.v.x * x + kept.v.y * y)) / (len2(kept.v) * Math.hypot(x, y));
        if (cos > 0.5 && (!best || cos > best.cos - STICKY))
            return way({ o: kept, sign: now.sign });
    }
    return best && way(best);
}
function advance(s, dt) {
    const p = inHand();
    if (!p || s.finger === null)
        return;
    const way = s.stick.step(dt, (x, y, now) => pick(s.ways(p), x, y, now), settings.sens);
    if (way)
        s.go(p, way);
}
// ---- the fingers, one for each stick at the same time
export const sticksHeld = () => SIDES.some((s) => s.finger !== null);
function release(s) {
    if (s.finger === null)
        return;
    s.finger = null;
    s.stick.release();
    s.el.classList.remove("stick--held");
    s.knob.style.transform = "";
    if (!sticksHeld())
        later.history.end();
}
for (const s of SIDES) {
    const follow = (e) => {
        const r = s.el.getBoundingClientRect(), reach = r.width * 0.32; // from the middle to the knob all the way
        s.stick.push((e.clientX - r.left - r.width / 2) / reach, (e.clientY - r.top - r.height / 2) / reach);
        s.knob.style.transform = `translate(${s.stick.x * reach}px, ${s.stick.y * reach}px)`;
        advance(s, 0); // a quick flick counts, however few the frames are
    };
    s.el.addEventListener("pointerdown", (e) => {
        if (s.finger !== null || e.button !== 0)
            return;
        e.preventDefault();
        s.el.setPointerCapture(e.pointerId);
        // from the first stick pushed to the last one let go: one move for «Annulla»
        if (!sticksHeld())
            later.history.begin();
        s.finger = e.pointerId;
        s.el.classList.add("stick--held");
        follow(e);
    });
    s.el.addEventListener("pointermove", (e) => { if (e.pointerId === s.finger)
        follow(e); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"])
        s.el.addEventListener(ev, (e) => { if (e.pointerId === s.finger)
            release(s); });
    s.el.addEventListener("contextmenu", (e) => e.preventDefault());
}
// ---- the look
/** An arrow each way for each way on offer, the one in hand brighter. */
function spokes(s, p) {
    const now = s.stick.way, out = [];
    for (const o of s.ways(p))
        for (const sign of [1, -1]) {
            const deg = Math.round((Math.atan2(o.v.y * sign, o.v.x * sign) * 180) / Math.PI);
            out.push(`<path transform="rotate(${deg})" d="M37,-6 L46,0 L37,6 Z"${now && now.sign === sign && now.axis.join() === o.axis.join() ? ' class="now"' : ""}/>`);
        }
    const drawn = out.join("");
    if (drawn !== s.drawn) {
        s.drawn = drawn;
        s.svg.innerHTML = drawn;
    }
}
/** Every frame. */
export function sticksFrame(dt) {
    const enabled = settings.sticks && hasTouch, on = enabled && !!state.selected;
    document.body.classList.toggle("sticks-on", enabled);
    // also with no piece in hand: they show as soon as one is taken, before the next frame
    box.dataset.move = settings.stickMove;
    box.dataset.size = settings.stickSize;
    if (!on) {
        if (sticksHeld())
            SIDES.forEach(release);
        return;
    }
    for (const s of SIDES) {
        advance(s, dt);
        const p = inHand();
        if (p)
            spokes(s, p);
    }
}
provide({ sticksHeld });
