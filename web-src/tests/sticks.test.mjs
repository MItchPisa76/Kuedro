// What a stick does, without a page (src/sticks.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { PACE, PUSH, STICKS, Stick } from "../js/sticks.js";

const X = [1, 0, 0], Y = [0, 1, 0];
/** Right and left along X, up and down along Y. */
const pick = (x, y) => (Math.abs(x) >= Math.abs(y) ? { axis: X, sign: Math.sign(x) } : { axis: Y, sign: -Math.sign(y) });
/** The steps taken in some seconds, at 60 frames a second. */
const steps = (s, seconds, speed) => { let n = 0; for (let k = 0; k < Math.round(seconds * 60); k++) if (s.step(1 / 60, pick, speed)) n++; return n; };

test("a push gives one step at once, and only one if it is short", () => {
  const s = new Stick(PACE.move);
  s.push(1, 0);
  assert.deepEqual(s.step(0, pick), { axis: X, sign: 1 });
  assert.equal(steps(s, PACE.move.first * 0.8), 0);
  s.release();
  assert.equal(steps(s, 1), 0);
});

test("barely touched it does nothing; once pushed it stops nearer the middle", () => {
  const s = new Stick(PACE.move);
  s.push(PUSH.on - 0.02, 0);
  assert.equal(steps(s, 1), 0);
  s.push(PUSH.on + 0.02, 0);
  assert.ok(s.step(0, pick));
  s.push(PUSH.on - 0.02, 0);
  s.step(0, pick);
  assert.ok(s.way);
  s.push(PUSH.off - 0.02, 0);
  s.step(0, pick);
  assert.equal(s.way, null);
});

test("held it goes on, faster the further it is pushed and with more sensitivity; turns are slower", () => {
  const held = (pace, far, speed) => { const s = new Stick(pace); s.push(far, 0); return steps(s, 2, speed); };
  const half = held(PACE.move, 0.6), full = held(PACE.move, 1);
  assert.ok(half >= 6 && full > half * 1.5, `${half}, ${full}`);
  assert.ok(held(PACE.move, 1, 2) > full * 1.4);
  assert.ok(held(PACE.turn, 1) < full / 2);
});

test("another way: after a moment, so passing over one on the way round takes no step", () => {
  const s = new Stick(PACE.move);
  s.push(1, 0); s.step(0, pick);
  s.push(0, 1);
  assert.equal(s.step(1 / 60, pick), null);
  s.push(-1, 0);
  assert.equal(s.step(1 / 60, pick), null);
  let way = null;
  for (let k = 0; k < 10 && !way; k++) way = s.step(1 / 60, pick);
  assert.deepEqual(way, { axis: X, sign: -1 });
});

test("pushed beyond the rim it stays on the rim", () => {
  const s = new Stick(PACE.move);
  s.push(3, 4);
  assert.ok(Math.abs(Math.hypot(s.x, s.y) - 1) < 1e-9);
});

test("the plugin's choices are all different", () => {
  for (const r of STICKS.rows) assert.equal(new Set(r.choices.map((c) => c.id)).size, r.choices.length);
});
