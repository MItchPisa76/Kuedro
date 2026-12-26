import test from "node:test";
import assert from "node:assert/strict";
import { parsePieceColors, formatPieceColors, PieceColors } from "../js/piece-colors.js";

test("piece colours: from the address and back", () => {
  const text = "X-ff0000,J-2050c0";
  assert.equal(formatPieceColors(parsePieceColors(text)), text);
  assert.equal(formatPieceColors(parsePieceColors("X-ff0000,T-boh,,-00ff00,U")), "X-ff0000");
  assert.equal(parsePieceColors(null).size, 0);
});

test("piece colours: set, changed, cleared", () => {
  const c = new PieceColors(new URLSearchParams("piececolors=X-ff0000"));
  c.set("X", [0, 0, 1]);
  assert.equal(c.param(), "X-0000ff");
  assert.equal(c.get("T"), undefined);
  c.clear();
  assert.equal(c.any, false);
  assert.equal(c.param(), "");
});
