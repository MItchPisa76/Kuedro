// The stopwatch of the challenge (src/stopwatch.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Stopwatch, timeText } from "../js/stopwatch.js";

test("only the time while it runs counts", () => {
  const w = new Stopwatch();
  w.tick(1000, true);
  assert.equal(w.ms, 0, "it starts from the first moment it runs");
  w.tick(1500, true);
  w.tick(1600, false); // a menu opens
  w.tick(9000, false);
  w.tick(9100, true); // it closes
  w.tick(9400, true);
  assert.equal(w.ms, 800);
});

test("set: a new game from 0, or a time found again", () => {
  const w = new Stopwatch();
  w.tick(0, true);
  w.tick(500, true);
  w.set();
  w.tick(5000, true);
  assert.equal(w.ms, 0);
  w.set(60000);
  w.tick(7000, true);
  w.tick(7250, true);
  assert.equal(w.ms, 60250);
});

test("the time as text", () => {
  assert.deepEqual([0, 999, 65000, 600000, 3599999, 3665000].map(timeText), ["0:00", "0:00", "1:05", "10:00", "59:59", "1:01:05"]);
});
