import { test } from "node:test";
import assert from "node:assert/strict";
import { boxCells } from "../js/game.js";
import { decodePrint, encodePrint, printedSide, SIDES, SIDE_NAMES } from "../js/face-print.js";
import { encodeFigure, goalName, printFor, saveFigure } from "../js/figures.js";

test("a print is written in an address and read back", () => {
  assert.equal(encodePrint({ sides: ["top", "front"], text: "", places: {} }), "front.top");
  assert.equal(encodePrint({ sides: ["top"], text: "  Ciao~ a  tutti ", places: {} }), "top~Ciao~ a tutti");
  assert.equal(encodePrint({ sides: [], text: "x", places: {} }), "");
  assert.deepEqual(decodePrint("top~Ciao~ a tutti"), { sides: ["top"], text: "Ciao~ a tutti", places: {} });
  assert.deepEqual(decodePrint("top.front"), { sides: ["front", "top"], text: "", places: {} });
  for (const c of [null, undefined, "", "inside", "~x", "<b>"]) assert.equal(decodePrint(c), null, String(c));
});

test("a picture moved and resized: its place is in the code, only where it is not the usual one", () => {
  const places = { front: { x: 10, y: -5, zoom: 150, turn: 0 }, top: { x: 0, y: 0, zoom: 100, turn: 0 }, left: { x: 1, y: 1, zoom: 50, turn: 0 } };
  const code = encodePrint({ sides: ["front", "top"], text: "A(1,2,3).b", places });
  assert.equal(code, "front(10,-5,150).top~A(1,2,3).b");
  assert.deepEqual(decodePrint(code), { sides: ["front", "top"], text: "A(1,2,3).b", places: { front: places.front } });
  assert.deepEqual(decodePrint("front(999,-999,9999)").places.front, { x: 100, y: -100, zoom: 400, turn: 0 });
  assert.equal(encodePrint({ sides: ["front"], text: "", places: { front: { x: 0.2, y: -0.4, zoom: 100.3, turn: 0.4 } } }), "front");
  // turned: a fourth number, always the short way of writing it
  const turned = (turn) => encodePrint({ sides: ["front"], text: "", places: { front: { x: 0, y: 0, zoom: 100, turn } } });
  assert.deepEqual([45, -90, 180, -180, 270, 360, 725].map(turned), ["(0,0,100,45)", "(0,0,100,-90)", "(0,0,100,180)", "(0,0,100,180)", "(0,0,100,-90)", "", "(0,0,100,5)"].map((p) => "front" + p));
  assert.deepEqual(decodePrint("front(0,0,100,-90)").places.front, { x: 0, y: 0, zoom: 100, turn: -90 });
  for (const c of ["front(1,2)", "front()", "(1,2,3)", "front(1,2,3", "front(1,2,3,4,5)"]) assert.equal(decodePrint(c), null, c);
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
