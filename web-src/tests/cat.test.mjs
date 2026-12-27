import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../js/game.js";
import { LEVEL } from "../js/level-data.js";
import { CAT, STRIKE_AT, VISIT, catPose, catPrey, fleePose, scatter } from "../js/cat.js";

const PATH = { far: 20, near: 6, top: 4 };

test("the visit: from out of the screen onto the figure and away, with no leaps from a frame to the next", () => {
  assert.equal(catPose(0, PATH).x, -PATH.far);
  assert.deepEqual([catPose(STRIKE_AT, PATH).x, catPose(STRIKE_AT, PATH).y], [0, PATH.top]);
  assert.ok(catPose(STRIKE_AT, PATH).paw > 0);
  assert.equal(catPose(VISIT, PATH), null);
  let was = catPose(0, PATH);
  for (let t = 0.01; t < VISIT; t += 0.01) {
    const p = catPose(t, PATH);
    assert.ok(p.x >= was.x - 1e-9 && p.x - was.x < 0.3 && Math.abs(p.y - was.y) < 0.4 && p.y > -1e-9, `at ${t}`);
    was = p;
  }
});

test("sent away: from where it is back to where it came from", () => {
  const from = catPose(2.2, PATH), start = fleePose(0, from, PATH);
  assert.deepEqual([start.x, start.y], [from.x, from.y]);
  const end = fleePose(CAT.flee * 0.999, from, PATH);
  assert.ok(Math.abs(end.x + PATH.far) < 0.1 && end.y === 0);
  assert.equal(fleePose(CAT.flee, from, PATH), null);
});

test("it throws the placed pieces out of the figure, none on another, in one change; never the spared ones", () => {
  const game = new Game(LEVEL);
  for (const p of game.pieces.slice(0, 8)) game.placeInFigure(p);
  const placed = catPrey(game, () => false), [fixed] = placed;
  assert.ok(placed.length > CAT.pieces);
  let changes = 0;
  game.onChange(() => changes++);
  const at = fixed.pos.slice(), prey = catPrey(game, (p) => p === fixed);
  const hit = scatter(game, prey, () => 0);
  assert.equal(changes, 1);
  assert.equal(hit.length, CAT.pieces);
  assert.ok(!hit.includes(fixed));
  assert.deepEqual([fixed.pos, fixed.state], [at, "ok"]);
  for (const p of hit) assert.equal(p.state, "outside");
  assert.equal(game.sharedCells().length, 0);
});

test("nothing to throw: no change", () => {
  const game = new Game(LEVEL);
  game.onChange(() => assert.fail("changed"));
  assert.deepEqual(scatter(game, catPrey(game, () => false), () => 0), []);
});
