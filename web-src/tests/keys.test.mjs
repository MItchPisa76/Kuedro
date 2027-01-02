// The keys of the game (src/keys.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, GROUPS, actionOf, canBeKey, defaultKeys, giveKey, keyName, keyOf, readKeys, writeKeys } from "../js/keys.js";

const press = (key, code = "", more = {}) => ({ key, code, ctrlKey: false, metaKey: false, ...more });

test("the keys from the start: one command each, all in the list of ⚙, nothing to write", () => {
  const keys = defaultKeys(), given = Object.values(keys).filter(Boolean);
  assert.equal(new Set(given).size, given.length);
  assert.ok(given.every(canBeKey));
  assert.deepEqual(GROUPS.flatMap((g) => g.ids), Object.keys(ACTIONS));
  assert.equal(writeKeys(keys), "");
  assert.deepEqual(readKeys(""), keys);
});

test("the command of a key pressed", () => {
  const keys = defaultKeys();
  assert.equal(actionOf(keys, press("ArrowLeft")), "left");
  assert.equal(actionOf(keys, press("Q", "KeyQ")), "spinL");
  assert.equal(actionOf(keys, press(" ", "Space")), "swap");
  assert.equal(actionOf(keys, press("x")), undefined);
  assert.equal(actionOf(keys, press("a", "KeyA", { ctrlKey: true })), undefined);
});

test("a keyboard with other letters: the one in that place; the Latin ones as they are written", () => {
  assert.equal(keyOf(press("ㅂ", "KeyQ")), "q");
  assert.equal(keyOf(press("Process", "KeyA")), "a");
  assert.equal(keyOf(press("й", "KeyQ")), "q");
  assert.equal(keyOf(press("a", "KeyQ")), "a"); // AZERTY
  assert.equal(keyOf(press(",", "KeyM")), ","); // AZERTY
  assert.equal(keyOf(press("è", "BracketLeft")), "è");
});

test("a key given to a command, and swapped with the one that had it", () => {
  const free = giveKey(defaultKeys(), "hint", "x");
  assert.equal(free.other, undefined);
  assert.equal(writeKeys(free.keys), "hint=x");
  const { keys, other } = giveKey(defaultKeys(), "left", "a");
  assert.equal(other, "turnL");
  assert.equal(keys.turnL, "ArrowLeft");
  assert.deepEqual(readKeys(writeKeys(keys)), keys);
  const none = giveKey(defaultKeys(), "undo", "h"); // it had no key to give back
  assert.equal(none.keys.hint, "");
  assert.deepEqual(readKeys(writeKeys(none.keys)), none.keys);
  assert.equal(writeKeys(giveKey(keys, "left", "ArrowLeft").keys), "");
});

test("signs that mean something in the setting", () => {
  for (const key of [",", "=", "%", "&", "è", "Space"]) {
    const { keys } = giveKey(defaultKeys(), "hint", key);
    assert.deepEqual(readKeys(writeKeys(keys)), keys, key);
  }
});

test("what is not good in the setting is left out", () => {
  assert.deepEqual(readKeys("boh=x,hint=Escape,left=F5,=,up,__proto__=x,right=Shift"), defaultKeys());
  const keys = readKeys("hint=x,undo=x,up=Q"); // the same key twice: the first; one of another command: taken from it
  assert.equal(keys.hint, "x");
  assert.equal(keys.undo, "");
  assert.equal(keys.up, "q");
  assert.equal(keys.spinL, "");
});

test("the names shown", () => {
  assert.equal(keyName("a"), "A");
  assert.equal(keyName("ArrowUp"), "↑");
  assert.equal(keyName("ß"), "ß");
  assert.equal(keyName(""), "");
});
