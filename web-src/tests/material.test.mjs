import { test } from "node:test";
import assert from "node:assert/strict";
import { pieceGeometry, pieceEdges, parseColor, colorHex } from "../js/material.js";
import { readFileSync } from "node:fs";
import * as THREE from "../vendor/three.module.min.js";
import { LEVEL } from "../js/level-data.js";

/**
 * On a closed surface the oriented face areas cancel out: a crack, or a tab sticking out of a groove,
 * leaves a remainder. (Faces may meet in T-junctions, so edges are not compared one by one.)
 */
function closed(g) {
  const p = g.getAttribute("position").array, idx = g.getIndex().array;
  const sum = [0, 0, 0];
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    sum[0] += u[1] * v[2] - u[2] * v[1];
    sum[1] += u[2] * v[0] - u[0] * v[2];
    sum[2] += u[0] * v[1] - u[1] * v[0];
  }
  return Math.hypot(...sum) < 1e-6;
}

test("with a groove every piece is still a closed surface (no cracks at edges and inside corners)", () => {
  for (const def of [...LEVEL.pieces, ...LEVEL.jollyForms]) {
    const g = pieceGeometry(def.cells, def.cells[0], 3, 0.09);
    assert.ok(closed(g), def.name);
  }
});

test("the groove makes a piece smaller by twice the gap", () => {
  const g = pieceGeometry([[0, 0, 0]], [0, 0, 0], 3, 0.1);
  g.computeBoundingBox();
  const size = g.boundingBox.max.x - g.boundingBox.min.x;
  assert.ok(Math.abs(size - 2.8) < 1e-6, String(size));
});

test("colours: hex with or without #, short form; anything else is refused", () => {
  assert.equal(colorHex(parseColor("#e01c29")), "#e01c29");
  assert.equal(colorHex(parseColor("e01c29")), "#e01c29");
  assert.equal(colorHex(parseColor("f00")), "#ff0000");
  assert.equal(parseColor("multi"), null);
  assert.equal(parseColor("javascript:alert(1)"), null);
});

// ------------------------------------------------------------------ outlines
const GOALS = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));
const SHAPES = [...LEVEL.pieces, ...LEVEL.jollyForms, ...GOALS.map((g) => ({ name: g.name, cells: g.cells }))];

/** The real edges of a set of cubes, counted on the unit lattice: where 1 or 3 of the 4 cubes around
 * an edge are there, or 2 that only touch along it. */
function realEdges(cells) {
  const set = new Set(cells.map((c) => c.join()));
  const has = (c) => set.has(c.join());
  const edges = new Set();
  for (const c of cells)
    for (let a = 0; a < 3; a++) {
      const [b, d] = [0, 1, 2].filter((i) => i !== a);
      for (const sb of [0, 1]) for (const sd of [0, 1]) {
        // the edge along axis a at the corner (c_b + sb - 0.5, c_d + sd - 0.5); the 4 cubes around it, in turn
        const at = (ob, od) => { const q = c.slice(); q[b] += sb - 1 + ob; q[d] += sd - 1 + od; return has(q); };
        const ring = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
        const n = ring.filter(Boolean).length;
        const real = n === 1 || n === 3 || (n === 2 && ring[0] === ring[2]);
        if (!real) continue;
        const k = c.slice(); k[b] += sb; k[d] += sd;
        edges.add(a + ":" + k.join());
      }
    }
  return edges;
}
const segments = (g) => {
  const p = g.getAttribute("position").array, out = [];
  for (let i = 0; i < p.length; i += 6) out.push([[p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]]]);
  return out;
};
const length = (segs) => segs.reduce((t, [a, b]) => t + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 0);

test("outlines: only the real edges of every piece, jolly form and figure, none inside a face", () => {
  const S = 3;
  for (const def of SHAPES) {
    const pivot = def.cells[0];
    const real = realEdges(def.cells);
    const segs = segments(pieceEdges(def.cells, pivot, S, 0));
    for (const [a, b] of segs) {
      // every segment lies on a real edge of the lattice
      const axis = [0, 1, 2].find((i) => Math.abs(a[i] - b[i]) > 1e-6);
      const m = a.map((v, i) => (v + b[i]) / 2 / S + pivot[i]);
      const k = m.map((v, i) => (i === axis ? Math.floor(v + 0.5) : Math.round(v + 0.5)));
      assert.ok(real.has(axis + ":" + k.join()), `${def.name}: a line inside a face at ${m.map((v) => v.toFixed(2))}`);
    }
    // and all of them are drawn
    assert.ok(Math.abs(length(segs) - real.size * S) < 1e-4, `${def.name}: ${length(segs)} vs ${real.size * S}`);
  }
});

test("outlines with the groove: no lines where the face is cut into strips", () => {
  const S = 3, gap = 0.09;
  let removed = 0;
  for (const def of [...LEVEL.pieces, ...LEVEL.jollyForms]) {
    const real = realEdges(def.cells);
    const segs = segments(pieceEdges(def.cells, def.cells[0], S, gap));
    const len = length(segs);
    // the inset solid has the same edges, each shorter or longer by at most 2 gaps
    assert.ok(Math.abs(len - real.size * S) <= real.size * 2 * gap + 1e-6, `${def.name}: ${len} vs ${real.size * S}`);
    const raw = new THREE.EdgesGeometry(pieceGeometry(def.cells, def.cells[0], S, gap), 1);
    removed += length(segments(raw)) - len;
  }
  assert.ok(removed > 0, "plain EdgesGeometry draws extra lines on these faces");
});
