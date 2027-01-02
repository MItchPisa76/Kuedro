// The two sticks on the screen (⚙ «Plugin», setting `sticks`; what a stick does: ../sticks.ts). They are there with a piece
// in hand, whatever the way of moving: pushed towards a side, the piece goes, or its front turns, that way on the
// screen. The ways are the ones of the gestures (gesture-options.ts) and the spokes show them as the view has them.
// To drive them with something else (a gamepad) it is enough to call push() and release() of SIDES' sticks.
import { find } from "../dom.js";
import { PACE, Stick, type Way } from "../sticks.js";
import type { Cell, Piece } from "../game.js";
import { msg, t } from "./language.js";
import { settings } from "./settings.js";
import { game, isLocked } from "./current-game.js";
import { ui } from "./ui.js";
import { hasTouch } from "./controls.js";
import { viewOf } from "./views.js";
import { turnPiece } from "./moves.js";
import { menuOpen } from "./keyboard.js";
import { closest, len2, moveOptions, turnOptions, type Chosen, type GestureOption } from "./gesture-options.js";
import { screenOf } from "./drag.js";
import { tooFar } from "./move-follow.js";
import { state } from "./state.js";
import { later, provide } from "./links.js";

interface StickWay extends Way { axis: Cell; o: GestureOption }
const STICKY = 0.1; // the way in hand is kept unless another is closer to the push by this much (cosine)

/** The two sticks: the ways each has for a piece, and a step of it. */
const KINDS = [
  {
    kind: "move", label: msg("MUOVI"), name: msg("Stick che sposta il pezzo"),
    ways: (p: Piece) => moveOptions(p),
    go(p: Piece, { axis, sign }: StickWay) {
      const way = axis.map((v) => v * sign);
      if (!tooFar(p, way)) game.move(p, way); // held, it must not throw the piece back to the tray
    },
  },
  {
    kind: "turn", label: msg("RUOTA"), name: msg("Stick che ruota il pezzo"),
    // as taken in its middle: the side toward the player follows the stick
    ways: (p: Piece) => { const c = screenOf(p); return turnOptions(p, c.x, c.y); },
    go(p: Piece, { axis, sign, o }: StickWay) { turnPiece(p, axis.map((v) => v * sign), o.arcs!.find((a) => a.sign === sign)!.quarters); },
  },
] as const;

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
  return { ...k, el, svg: find<SVGSVGElement>(el, "svg"), knob: find(el, ".stick__knob"), stick: new Stick<StickWay>(PACE[k.kind]), finger: null as number | null, drawn: "" };
});
type Side = (typeof SIDES)[number];

/** The piece the sticks work on now. */
function inHand(): Piece | null {
  const p = state.selected;
  return p && p.onBoard && !isLocked(p) && !viewOf(p).flying && !state.drag && !game.solved && !menuOpen() ? p : null;
}
/** The way on offer closest to the push; the one in hand as long as it is about as close. */
function pick(options: GestureOption[], x: number, y: number, now: StickWay | null): StickWay | null {
  const best = closest(options, x, y);
  const kept = now && options.find((o) => o.axis.join() === now.axis.join());
  const way = ({ o, sign }: Chosen): StickWay => ({ axis: o.axis, sign, o });
  if (kept) {
    const cos = (now.sign * (kept.v.x * x + kept.v.y * y)) / (len2(kept.v) * Math.hypot(x, y));
    if (cos > 0.5 && (!best || cos > best.cos - STICKY)) return way({ o: kept, sign: now.sign });
  }
  return best && way(best);
}
function advance(s: Side, dt: number) {
  const p = inHand();
  if (!p || s.finger === null) return;
  const way = s.stick.step(dt, (x, y, now) => pick(s.ways(p), x, y, now), settings.sens);
  if (way) s.go(p, way);
}

// ---- the fingers, one for each stick at the same time
export const sticksHeld = () => SIDES.some((s) => s.finger !== null);
function release(s: Side) {
  if (s.finger === null) return;
  s.finger = null;
  s.stick.release();
  s.el.classList.remove("stick--held");
  s.knob.style.transform = "";
  if (!sticksHeld()) later.history.end();
}
for (const s of SIDES) {
  const follow = (e: PointerEvent) => {
    const r = s.el.getBoundingClientRect(), reach = r.width * 0.32; // from the middle to the knob all the way
    s.stick.push((e.clientX - r.left - r.width / 2) / reach, (e.clientY - r.top - r.height / 2) / reach);
    s.knob.style.transform = `translate(${s.stick.x * reach}px, ${s.stick.y * reach}px)`;
    advance(s, 0); // a quick flick counts, however few the frames are
  };
  s.el.addEventListener("pointerdown", (e) => {
    if (s.finger !== null || e.button !== 0) return;
    e.preventDefault();
    s.el.setPointerCapture(e.pointerId);
    // from the first stick pushed to the last one let go: one move for «Annulla»
    if (!sticksHeld()) later.history.begin();
    s.finger = e.pointerId;
    s.el.classList.add("stick--held");
    follow(e);
  });
  s.el.addEventListener("pointermove", (e) => { if (e.pointerId === s.finger) follow(e); });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    s.el.addEventListener(ev, (e) => { if (e.pointerId === s.finger) release(s); });
  s.el.addEventListener("contextmenu", (e) => e.preventDefault());
}

// ---- the look
/** An arrow each way for each way on offer, the one in hand brighter. */
function spokes(s: Side, p: Piece) {
  const now = s.stick.way, out: string[] = [];
  for (const o of s.ways(p)) for (const sign of [1, -1]) {
    const deg = Math.round((Math.atan2(o.v.y * sign, o.v.x * sign) * 180) / Math.PI);
    out.push(`<path transform="rotate(${deg})" d="M37,-6 L46,0 L37,6 Z"${now && now.sign === sign && now.axis.join() === o.axis.join() ? ' class="now"' : ""}/>`);
  }
  const drawn = out.join("");
  if (drawn !== s.drawn) { s.drawn = drawn; s.svg.innerHTML = drawn; }
}
/** Every frame. */
export function sticksFrame(dt: number) {
  const enabled = settings.sticks && hasTouch, on = enabled && !!state.selected;
  document.body.classList.toggle("sticks-on", enabled);
  // also with no piece in hand: they show as soon as one is taken, before the next frame
  box.dataset.move = settings.stickMove;
  box.dataset.size = settings.stickSize;
  if (!on) { if (sticksHeld()) SIDES.forEach(release); return; }
  for (const s of SIDES) {
    advance(s, dt);
    const p = inHand();
    if (p) spokes(s, p);
  }
}

provide({ sticksHeld });
