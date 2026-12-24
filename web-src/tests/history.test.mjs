import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../js/game.js";
import { LEVEL } from "../js/level-data.js";
import { History, applySnapshot } from "../js/history.js";

function setup() {
  const game = new Game(LEVEL), history = new History(game);
  game.onChange(() => history.note());
  const undo = () => { const s = history.undo(); if (s) { applySnapshot(game, s.board); game.emit(); } return s; };
  return { game, history, undo, p: game.pieces[0], q: game.pieces[1] };
}
const X = [1, 0, 0], Y = [0, 1, 0];

test("each move is undone on its own, back to the tray", () => {
  const { game, history, undo, p } = setup();
  assert.equal(undo(), null);
  game.placeFromTray(p);
  const pos = p.pos.slice(), rot = p.rot;
  game.move(p, X);
  game.rotate(p, Y);
  undo();
  assert.deepEqual([p.pos, p.rot], [[pos[0] + 1, pos[1], pos[2]], rot]);
  undo();
  assert.deepEqual(p.pos, pos);
  assert.deepEqual(undo().changed, [0]);
  assert.equal(p.onBoard, false);
  assert.equal(history.canUndo, false);
});

test("a whole gesture is one step; there and back is none", () => {
  const { game, history, undo, p } = setup();
  game.placeFromTray(p);
  const pos = p.pos.slice();
  history.begin(); game.move(p, X); game.move(p, X); game.move(p, Y); history.end();
  undo();
  assert.deepEqual(p.pos, pos);
  history.begin(); game.move(p, X); game.move(p, [-1, 0, 0]); history.end();
  undo();
  assert.equal(p.onBoard, false);
});

test("a joined change goes back with the move before it", () => {
  const { game, history, undo, p } = setup();
  game.placeFromTray(p);
  const pos = p.pos.slice();
  game.move(p, X);
  // also inside the click that causes it
  history.begin(); history.join(() => game.move(p, Y)); history.end();
  undo();
  assert.deepEqual(p.pos, pos);
});

test("a piece sent to the tray comes back where it was, the jolly in its form", () => {
  const { game, undo } = setup(), j = game.jolly;
  game.setJollyForm(2); // in the tray: not a step
  game.placeFromTray(j);
  const cells = j.worldCells().map(String);
  game.setJollyForm(1);
  undo();
  assert.deepEqual(j.worldCells().map(String), cells);
  game.toTray(j);
  game.setJollyForm(0);
  undo();
  assert.equal(j.onBoard, true);
  assert.deepEqual(j.worldCells().map(String), cells);
});

test("a new game leaves nothing to undo, and the steps are limited", () => {
  const { game, history, p } = setup();
  game.placeFromTray(p);
  history.reset();
  assert.equal(history.undo(), null);
  const short = new History(game, 2);
  for (let i = 0; i < 5; i++) { game.move(p, X); short.note(); }
  assert.ok(short.undo() && short.undo());
  assert.equal(short.undo(), null);
});
