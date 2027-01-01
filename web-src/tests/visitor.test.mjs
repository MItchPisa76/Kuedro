import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../js/game.js";
import { LEVEL } from "../js/level-data.js";
import { ANY_MODE, Visitor, modeChoices, modeOf, preyOf, push, repair, scatter } from "../js/visitor.js";
import { VISITORS } from "../js/visitors/index.js";
import { cat as plugin } from "../js/visitors/cat/index.js";

const catMode = (id) => modeOf(plugin, id);
const none = () => false, flat = () => 0;
function setup(n = 8) {
  const game = new Game(LEVEL);
  for (const p of game.pieces.slice(0, n)) game.placeInFigure(p);
  return { game, prey: () => preyOf(game, none) };
}
/** A visit with no page: the game is a real one, the loose pieces go back after `patience` teases. */
function visit(mode, { patience = 6, stays = () => false, quiet = false, again = () => false } = {}) {
  const { game, prey } = setup(), log = { hits: [], teased: 0, hissed: 0, sniffed: 0, scratched: null };
  let damage = [];
  // beside the first cube of a piece, on the floor or a cube up
  const reach = (piece) => { const [x, y, z] = piece.worldCells()[0], aim = [x - 1.5, y + 0.5, z - 1.5]; return { piece, aim, at: [aim[0] + 1.2, y, aim[2]], on: null }; };
  const world = {
    size: 2, height: 4, far: 20, near: 5, way: [0.6, 0.8],
    target: () => { const [piece] = prey(); return piece ? reach(piece) : null; },
    toy: (but) => {
      const all = damage.map((d) => d.piece).filter((p) => p.onBoard && p.state !== "ok"), piece = all.find((p) => p !== but) ?? all[0];
      return piece ? reach(piece) : null;
    },
    clear: () => !prey().length,
    hit: (n, piece) => {
      near(piece);
      assert.equal(log.scratched, piece, "sniffed, scratched, then hit");
      const hit = scatter(game, prey().sort((a, b) => (b === piece) - (a === piece)), n, flat);
      assert.equal(hit[0].piece, piece);
      damage.push(...hit); log.hits.push(hit.length);
    },
    stays, quiet: () => quiet, again, nook: () => [4, 0, 4], facing: () => [4, 0, 4], pointer: () => [6, 0, 1], hiss: () => { log.hissed++; },
    scratch: (piece) => { near(piece); assert.ok(log.sniffed > 0.8); log.scratched = piece; log.sniffed = 0; },
    tease: (piece) => { near(piece); assert.equal(log.scratched, piece); if (++log.teased === patience) repair(game, damage, none); },
  };
  /** The piece it hits is right before it, wherever that is. */
  const near = (piece) => {
    const { at, aim } = reach(piece);
    assert.ok(Math.hypot(...cat.pose.at.map((v, i) => v - at[i])) < 0.01, `beside it: ${cat.pose.at} for ${at}`);
    const yaw = Math.atan2(at[2] - aim[2], aim[0] - at[0]);
    assert.ok(Math.cos(cat.pose.yaw - yaw) > 0.95, `looking at it: ${cat.pose.yaw} for ${yaw}`);
  };
  const cat = new Visitor(world, () => mode), step = cat.step.bind(cat);
  cat.step = (dt, held) => { if (cat.pose.sniff > 0.5) log.sniffed += dt; return step(dt, held); };
  return { cat, log, world, game };
}
/** Plays the visit to its end; every frame the cat is near where it was and not under the floor. */
function play(cat, seconds = 300) {
  let t = 0, was = cat.pose.at, groomed = 0;
  const dt = 1 / 60;
  for (; cat.step(dt); t += dt) {
    const at = cat.pose.at;
    assert.ok(at.every(Number.isFinite) && Number.isFinite(cat.pose.yaw), `a place at ${t}`);
    assert.ok(Math.hypot(...at.map((v, i) => v - was[i])) < 0.8 && at[1] > -1e-9, `no leap at ${t}: ${was} -> ${at}`);
    if (Math.max(cat.pose.groom, cat.pose.rest) > 0.9) groomed += dt;
    was = at;
    assert.ok(t < seconds, "it never ends");
  }
  return { t, groomed, at: was };
}

for (const { id, modes } of VISITORS) for (const mode of modes)
  test(`${id}, ${mode.id}: comes, throws the pieces about and goes out of the screen, with no leaps`, () => {
    const { cat, log } = visit(mode);
    const { at } = play(cat);
    assert.ok(log.hits.length && log.hits.every((n) => n > 0));
    assert.ok(Math.hypot(at[0], at[2]) > 19.9 && at[1] === 0);
  });

test("the modes have their own names, and «a caso» takes one of them", () => {
  assert.equal(new Set(modeChoices(plugin).map((m) => m.id)).size, plugin.modes.length + 1);
  assert.equal(catMode("uno").id, "uno");
  assert.deepEqual([0, 0.99].map((r) => modeOf(plugin, ANY_MODE.id, () => r)), [plugin.modes[0], plugin.modes.at(-1)]);
});

test("uno: one piece at a time, a wash or a nap after each, until none is left", () => {
  const { cat, log } = visit(catMode("uno")), placed = setup().prey().length;
  const { groomed } = play(cat);
  assert.deepEqual(log.hits, Array(placed).fill(1));
  assert.ok(groomed > placed * 2);
});

test("tutto: every piece at once, then it plays until they are back", () => {
  const { cat, log, game } = visit(catMode("tutto"), { patience: 9 });
  play(cat);
  assert.deepEqual([log.hits, log.teased], [[setup().prey().length], 9]);
  assert.ok(game.pieces.slice(0, 5).every((p) => p.state === "ok"));
});

test("it stays near the figure: it rests, plays only when left alone, tries again when it is time, goes when it is not to stay", () => {
  for (const quiet of [false, true]) {
    let looks = 0, tricks = 0;
    const { cat, log } = visit(catMode("zampata"), { patience: Infinity, quiet, stays: () => ++looks < 8, again: () => looks === 5 && !tricks++ });
    const { groomed } = play(cat);
    assert.ok(groomed > 10, `${groomed}`);
    assert.equal(log.teased > 0, quiet);
    assert.equal(log.hits.length, 2);
  }
});

test("push: a loose piece a little farther from the figure, then back to the tray; repair brings it back from there too", () => {
  const { game, prey } = setup(), before = game.pieces.map((p) => [p.pos.slice(), p.rot, p.onBoard]);
  const damage = scatter(game, prey(), 1, flat), [{ piece }] = damage, far = () => Math.max(...piece.worldCells().map((c) => game.boxDistance(c)));
  let was = far(), pushes = 0;
  for (let d; piece.onBoard; pushes++) {
    d = push(game, piece, () => 0);
    assert.ok(!piece.onBoard || (far() >= was && piece.state !== "ok"));
    was = far();
    damage[0].inTray = d.inTray;
  }
  assert.ok(pushes > 0 && pushes < 6 && damage[0].inTray);
  repair(game, damage, none);
  assert.deepEqual(game.pieces.map((p) => [p.pos, p.rot, p.onBoard]), before);
});

test("sent away: off the screen in a moment, wherever it is; the blow waits while the player holds a piece", () => {
  for (const after of [0.5, 2, 4, 9]) {
    const { cat } = visit(catMode("tutto"), { patience: Infinity });
    for (let t = 0; t < after; t += 1 / 60) cat.step(1 / 60);
    cat.flee();
    assert.ok(play(cat).t < 3);
  }
  const { cat, log } = visit(catMode("zampata"));
  for (let t = 0; t < 20; t += 1 / 60) cat.step(1 / 60, true);
  assert.deepEqual(log.hits, []);
  play(cat);
  assert.equal(log.hits.length, 1);
});

test("sent away by the player it comes back once, hisses at the pointer and runs away again; sent away meanwhile, for good", () => {
  const start = () => { const v = visit(catMode("tutto"), { patience: Infinity }); for (let t = 0; t < 4; t += 1 / 60) v.cat.step(1 / 60); v.cat.flee(true); return v; };
  const { cat, log } = start();
  let toward = 0;
  const step = cat.step;
  cat.step = (dt) => { const on = step(dt); if (cat.pose.hiss > 0.9) toward = Math.cos(cat.pose.yaw - Math.atan2(4 - 1, 6 - 4)); cat.flee(true); return on; };
  const { at, t } = play(cat);
  assert.equal(log.hissed, 1);
  assert.ok(toward > 0.95 && t < 15 && Math.hypot(at[0], at[2]) > 19.9, `${toward} ${t}`);
  const again = start();
  while (!again.log.hissed) again.cat.step(1 / 60);
  again.cat.flee();
  assert.ok(play(again.cat).t < 3);
});

test("a click far off: an ambush there; near: a hiss; then it goes on as if nothing had happened", () => {
  for (const mode of plugin.modes) for (const at of [0.5, 2, 3.5, 5, 9]) {
    const { cat, log } = visit(mode), { cat: calm, log: same } = visit(mode);
    for (let t = 0; t < at; t += 1 / 60) cat.step(1 / 60);
    let landed = false;
    cat.pounce([-6, 0, 3], [-7, 0, 3]);
    const step = cat.step;
    cat.step = (dt) => { const on = step(dt); if (!landed && Math.hypot(cat.pose.at[0] + 6, cat.pose.at[2] - 3) < 0.01) { landed = true; cat.spit([0, 0, 9]); } return on; };
    play(cat);
    play(calm);
    assert.ok(landed && log.hissed === 1, `${mode.id} at ${at}`);
    assert.deepEqual([log.hits, log.teased], [same.hits, same.teased], `${mode.id} at ${at}`);
  }
});

test("scatter: out of the figure, none on another, in one change; the first ones of the list", () => {
  const { game, prey } = setup(), all = prey(), last = all.at(-1);
  let changes = 0;
  game.onChange(() => changes++);
  const at = last.pos.slice(), hit = scatter(game, all, all.length - 1, flat);
  assert.equal(changes, 1);
  assert.equal(hit.length, all.length - 1);
  assert.deepEqual([last.pos, last.state], [at, "ok"]);
  for (const { piece } of hit) assert.notEqual(piece.state, "ok");
  assert.equal(game.sharedCells().length, 0);
  const [taken] = scatter(game, [last], 1, flat, Math.random, 1);
  assert.deepEqual([taken.inTray, last.onBoard], [true, false]);
  changes = 1;
  assert.deepEqual(scatter(game, [], 5, flat), []);
  assert.equal(changes, 1);
});

test("repair: every piece where it was, but not on a place taken meanwhile", () => {
  const { game, prey } = setup(), before = game.pieces.map((p) => [p.pos.slice(), p.rot, p.onBoard]);
  const damage = scatter(game, prey(), 4, flat);
  assert.equal(repair(game, damage, none), damage.length);
  assert.deepEqual(game.pieces.map((p) => [p.pos, p.rot, p.onBoard]), before);
  const [a, b] = scatter(game, prey(), 2, flat);
  // the player puts b in the figure otherwise, over a's place
  b.piece.rot = b.rot; b.piece.pos = a.pos.slice();
  game.emit();
  const kept = b.piece.pos.slice(), shared = game.sharedCells().length;
  repair(game, [a], none);
  assert.deepEqual(b.piece.pos, kept);
  assert.equal(game.sharedCells().length, shared);
  assert.notEqual(a.piece.state, "ok");
});
