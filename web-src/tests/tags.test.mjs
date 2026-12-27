// The tags of the figures and the menu they make (src/tags.ts).
import test from "node:test";
import assert from "node:assert/strict";
globalThis.location ??= { search: "?db=off" };
const { NO_TAGS, cleanTag, readTagList, tagMenu, tagsOf, toggleTag } = await import("../js/tags.js");
const { encodeFigure } = await import("../js/figures.js");

const bar = (n) => Array.from({ length: n }, (_, x) => [x, 0, 0]);
const goals = [{ name: "Unity", cells: bar(2), ids: [1, 2] }, { name: "Ours", cells: bar(3) }, { name: "Easy", cells: bar(4) }];
const book = { tags: ["Origin", "Custom", "Facili", "Vuoto"], figures: { [encodeFigure(bar(4))]: ["Custom", "Facili"], [encodeFigure(bar(2))]: ["Origin", "Facili"] } };

test("with no tags given: Origin for the Unity database, Custom for the others", () => {
  assert.deepEqual(goals.map((g) => tagsOf(NO_TAGS, g)), [["Origin"], ["Custom"], ["Custom"]]);
  assert.deepEqual(goals.map((g) => tagsOf(book, g)), [["Origin", "Facili"], ["Custom"], ["Custom", "Facili"]]);
});

test("the menu shows the figures with a tag that is on", () => {
  const menu = (tagsOff, tagsOut = "") => tagMenu(book, goals, { filter: { tagsOff, tagsOut }, inTabs: false, asked: [] });
  assert.deepEqual(menu(""), { tabs: [], tab: null, shows: [true, true, true] });
  assert.deepEqual(menu("Custom").shows, [true, false, true]);
  assert.deepEqual(menu("Custom,Facili,Origin").shows, [false, false, false]);
  // an excluded tag wins over those shown
  assert.deepEqual(menu("", "Facili").shows, [false, true, false]);
  assert.deepEqual(menu("Origin", "Custom").shows, [true, false, false]);
  assert.deepEqual(menu("", "Origin,Custom").shows, [false, false, false]);
});

test("in tabs: one for each tag with figures, open on the first asked that is there", () => {
  const menu = (off, ...asked) => tagMenu(book, goals, { filter: { tagsOff: off, tagsOut: "" }, inTabs: true, asked });
  assert.deepEqual(menu("", null, "Facili"), { tabs: ["Origin", "Custom", "Facili"], tab: "Facili", shows: [true, false, true] });
  assert.deepEqual(menu("Origin", "Origin", "Boh"), { tabs: ["Custom", "Facili"], tab: "Custom", shows: [false, true, true] });
  assert.deepEqual(menu("Origin,Custom,Facili"), { tabs: [], tab: null, shows: [false, false, false] });
});

test("the setting that keeps the tags left out", () => {
  assert.equal(toggleTag("", "Molto facili"), "Molto facili");
  assert.equal(toggleTag("Origin,Custom", "Origin"), "Custom");
  assert.deepEqual(readTagList(" Origin, ,Custom"), ["Origin", "Custom"]);
  assert.equal(cleanTag("  a,  b\n" + "x".repeat(30)), "a b " + "x".repeat(16));
});
