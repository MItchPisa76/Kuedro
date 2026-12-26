import { test } from "node:test";
import assert from "node:assert/strict";
import { REACTIONS, reactionPose } from "../js/reactions.js";

for (const kind of Object.keys(REACTIONS)) {
  const { seconds } = REACTIONS[kind];
  const poses = Array.from({ length: 200 }, (_, i) => reactionPose(kind, (i / 200) * seconds));

  test(`${kind}: starts and ends with the piece in its place, then it is over`, () => {
    for (const p of [reactionPose(kind, 0), reactionPose(kind, seconds * 0.99999)]) {
      for (const k of ["lift", "side", "tilt", "glow"]) assert.ok(Math.abs(p[k]) < 1e-3, `${k} = ${p[k]}`);
      assert.ok(Math.abs(p.scale - 1) < 1e-3);
    }
    assert.equal(reactionPose(kind, seconds), null);
  });

  test(`${kind}: never into the piece below, never a whole cell away`, () => {
    for (const p of poses) assert.ok(p.lift >= 0 && p.lift < 1 && Math.abs(p.side) < 1);
  });

  test(`${kind}: with «reduce motion» only the light`, () => {
    const p = reactionPose(kind, seconds / 2, true);
    assert.deepEqual({ ...p, glow: 0 }, { lift: 0, side: 0, tilt: 0, scale: 1, glow: 0 });
    assert.ok(p.glow > 0.9);
  });
}

test("a good place hops, a dead end shakes sideways", () => {
  const most = (kind, k) => Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(reactionPose(kind, (i / 200) * REACTIONS[kind].seconds)[k])));
  assert.ok(most("good", "lift") > 0.3 && most("good", "side") === 0);
  assert.ok(most("bad", "side") > 0.15 && most("bad", "lift") === 0);
});
