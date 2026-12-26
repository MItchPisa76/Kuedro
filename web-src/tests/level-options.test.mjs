// Tests of the fixed options of a figure (js/level-options.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { FixedOptions, canBeFixed, readOpts } from "../js/level-options.js";

const game = (settings) => new FixedOptions((k) => settings[k], (k, v) => { settings[k] = v; });

test("the options written in opts: only names with a plain value", () => {
  assert.deepEqual(readOpts('{"print":"front~CIAO","hints":0,"a":null,"b":[1]}'), { print: "front~CIAO", hints: 0 });
  assert.deepEqual(readOpts({ hints: 2 }), { hints: 2 });
  for (const none of ["", null, undefined, "no", "[1]", "3"]) assert.deepEqual(readOpts(none), {});
});

test("a fixed option holds, and the general value comes back", () => {
  const settings = { hints: 2, bg: "" }, fixed = game(settings);
  assert.ok(fixed.fix("hints", 0));
  assert.ok(fixed.fix("hints", 1));
  assert.equal(settings.hints, 1);
  assert.equal(fixed.general("hints"), 2);
  assert.equal(fixed.general("bg"), "");
  fixed.free("hints");
  assert.equal(settings.hints, 2);
  assert.deepEqual(fixed.keys, []);
});

test("an unknown setting, another type or a menu setting is not fixed", () => {
  const settings = { hints: 2, sources: "goals" }, fixed = game(settings);
  assert.ok(!fixed.fix("nope", 1));
  assert.ok(!fixed.fix("hints", "0"));
  assert.ok(!fixed.fix("sources", "goalsNT"));
  assert.ok(!canBeFixed("tagsOff"));
  assert.deepEqual(settings, { hints: 2, sources: "goals" });
});

test("a change of the general settings goes under the fixed ones", () => {
  const settings = { hints: 2, bg: "" }, fixed = game(settings);
  fixed.fix("hints", 0);
  fixed.under(() => Object.assign(settings, { hints: 3, bg: "#112233" }));
  assert.deepEqual(settings, { hints: 0, bg: "#112233" });
  assert.equal(fixed.general("hints"), 3);
});
