// The two sticks, a plugin: one moves the piece in hand, the other turns it. Here what a stick does, with no page
// (tests/sticks.test.mjs); on the screen, and what a step is for the piece: app/sticks.ts. A stick only knows how far
// it is pushed (x, y from -1 to 1), so anything that gives two numbers can drive it.
import type { Plugin } from "./plugin.js";
import { msg } from "./i18n.js";

export const STICKS: Plugin = {
  id: "stick",
  name: msg("Due stick"), icon: "🕹️",
  about: msg("Due stick sullo schermo per il pezzo scelto: uno lo sposta, l'altro lo ruota. Più li spingi, più va veloce"),
  on: "sticks",
  touch: true,
  rows: [
    { kind: "choice", key: "stickMove", label: msg("Stick che sposta"), choices: [{ id: "left", label: msg("A sinistra") }, { id: "right", label: msg("A destra") }] },
    { kind: "choice", key: "stickSize", label: msg("Grandezza"), choices: [{ id: "small", label: msg("Piccoli") }, { id: "medium", label: msg("Medi") }, { id: "large", label: msg("Grandi") }] },
  ],
};

/** How fast a stick held goes on: seconds before the second step, then steps a second, from barely pushed to all the way. */
export interface Pace { first: number; slow: number; fast: number }
export const PACE = {
  move: { first: 0.28, slow: 3, fast: 9 },
  turn: { first: 0.5, slow: 1.2, fast: 3 },
} satisfies Record<string, Pace>;
/** How far it is pushed when it starts, and under which it is at rest again (shares of the way). */
export const PUSH = { on: 0.42, off: 0.3 };
const SETTLE = 0.08; // a new way counts after this many seconds: the thumb going round passes over others

/** A way a push can go: a grid axis and its sign. */
export interface Way { axis: readonly number[]; sign: number }
const same = (a: Way, b: Way) => a.sign === b.sign && a.axis.join() === b.axis.join();

export class Stick<W extends Way = Way> {
  x = 0;
  y = 0;
  /** the way it goes now, null at rest */
  way: W | null = null;
  private wait = 0;
  constructor(readonly pace: Pace) {}

  /** Pushed to (x, y); beyond the rim it stays on the rim. */
  push(x: number, y: number) {
    const far = Math.max(1, Math.hypot(x, y));
    this.x = x / far; this.y = y / far;
  }
  release() { this.x = this.y = this.wait = 0; this.way = null; }

  /**
   * After dt seconds: the step to take now, or null. A push gives one step at once, and held it repeats, faster the
   * further it is pushed. `pick` says which way a push goes, given the one it has; speed: 1 is normal.
   */
  step(dt: number, pick: (x: number, y: number, now: W | null) => W | null, speed = 1): W | null {
    const far = Math.hypot(this.x, this.y);
    if (far < (this.way ? PUSH.off : PUSH.on)) { this.way = null; return null; }
    const way = pick(this.x, this.y, this.way);
    if (!way) return null;
    const before = this.way;
    this.way = way;
    if (!before) { this.wait = this.pace.first; return way; }
    if (!same(before, way)) { this.wait = SETTLE; return null; }
    this.wait -= dt;
    if (this.wait > 0) return null;
    const share = Math.max(0, (far - PUSH.on) / (1 - PUSH.on));
    this.wait = 1 / ((this.pace.slow + (this.pace.fast - this.pace.slow) * share) * speed);
    return way;
  }
}
