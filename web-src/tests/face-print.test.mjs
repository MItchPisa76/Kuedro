import { test } from "node:test";
import assert from "node:assert/strict";
import { boxCells } from "../js/game.js";
import { decodePrint, encodePrint, printedSide, SIDES, SIDE_NAMES } from "../js/face-print.js";
import { encodeFigure, goalName, printFor, saveFigure } from "../js/figures.js";

test("a print is written in an address and read back", () => {
  assert.equal(encodePrint({ sides: ["top", "front"], text: "" }), "front.top");
  assert.equal(encodePrint({ sides: ["top"], text: "  Ciao~ a  tutti " }), "top~Ciao~ a tutti");
  assert.equal(encodePrint({ sides: [], text: "x" }), "");
  assert.deepEqual(decodePrint("top~Ciao~ a tutti"), { sides: ["top"], text: "Ciao~ a tutti" });
  assert.deepEqual(decodePrint("top.front"), { sides: ["front", "top"], text: "" });
  for (const c of [null, undefined, "", "inside", "~x", "<b>"]) assert.equal(decodePrint(c), null, String(c));
});

test("the sides are seen from outside: right x up = outwards", () => {
  for (const s of SIDE_NAMES) {
    const { n, u, v } = SIDES[s];
    assert.deepEqual([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]].map((x) => x + 0), [...n], s);
  }
});

test("each line of sight prints its first cell only", () => {
  const box = boxCells([4, 2, 8]);
  const top = printedSide(box, "top");
  assert.deepEqual([top.width, top.height, top.at.size], [4, 8, 32]);
  assert.ok([...top.at.keys()].every((k) => k.split(",")[1] === "1"));
  assert.deepEqual(top.at.get("0,1,7"), { x: 0, y: 0 });
  // two steps: seen from the front both are printed, the lower one in front
  const steps = printedSide([[0, 0, 0], [0, 1, 0], [0, 0, 1]], "front");
  assert.deepEqual([...steps.at.keys()].sort(), ["0,0,1", "0,1,0"]);
});

test("the print of a figure: the address first, then the one kept here", () => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const code = encodeFigure(boxCells([4, 4, 4]));
  assert.equal(printFor(code, "Cube4x4x4", ""), "");
  saveFigure({ title: "a", code, solution: null, print: "front" });
  assert.equal(printFor(code, "Cube4x4x4", ""), "front");
  assert.equal(printFor(code, "Cube4x4x4", `?goal=${goalName(code)}&print=top`), "top");
  assert.equal(printFor(code, "Cube4x4x4", "?goal=Cube4x4x4&print=top"), "top");
  assert.equal(printFor(code, "Cube4x4x4", "?goal=Pyramid2&print=top"), "front");
});
