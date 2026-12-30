// The simulated player (src/player-sim.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOST, simulatedTries } from "../js/player-sim.js";

const goals = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url)));
const tries = (name) => simulatedTries(goals.find((g) => g.name === name).cells);

test("always the same number, and more tries for a cube than for a flat figure", () => {
  const flat = tries("Triangle");
  assert.equal(tries("Triangle"), flat);
  assert.ok(flat >= 13 && flat < tries("Cube4x4x4"));
});

test("a figure that cannot be done is as hard as it gets", () => {
  assert.equal(simulatedTries(Array.from({ length: 64 }, (_, i) => [i, 0, 0])), MOST); // a row: only one piece is straight
});
