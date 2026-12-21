// The pure parts of the /webTS canvas renderer (webts/raster.ts, prepare.ts, depth.ts), compiled here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";

const out = mkdtempSync(join(tmpdir(), "kuedro-webts-"));
for (const f of ["raster", "prepare", "depth"]) {
  const src = readFileSync(new URL(`../webts/${f}.ts`, import.meta.url), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  writeFileSync(join(out, f + ".js"), js);
}
const { clipNear, mergeTriangles, affineFromTriangles, linearToSrgb } = await import(join(out, "raster.js"));
const { prepareGeometry } = await import(join(out, "prepare.js"));
const { DepthBuffer } = await import(join(out, "depth.js"));

test("clipNear keeps a polygon in front and cuts one across the near plane", () => {
  const front = [0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1];
  assert.equal(clipNear(front, 3, []).length, 12);
  // one corner behind (z < -w): the triangle becomes a quad
  const across = [0, 0, 0, 1, 1, 0, 0, 1, 0, 1, -3, 1];
  const r = clipNear(across, 3, []);
  assert.equal(r.length / 4, 4);
  for (let i = 0; i < r.length; i += 4) assert.ok(r[i + 2] + r[i + 3] >= -1e-9);
  assert.equal(clipNear([0, 0, -5, 1, 1, 0, -5, 1, 0, 1, -5, 1], 3, []).length, 0);
});

test("mergeTriangles joins the two halves of a quad, in order", () => {
  const tris = [[0, 1, 2], [0, 2, 3]];
  const polys = mergeTriangles(2, (i) => tris[i], () => [0, 0, 1]);
  assert.deepEqual(polys, [[0, 1, 2, 3]]);
  // two triangles in different planes stay apart
  const n = [[0, 0, 1], [1, 0, 0]];
  assert.equal(mergeTriangles(2, (i) => tris[i], (i) => n[i]).length, 2);
});

test("prepareGeometry cuts a face 3 cells long into 3 cells, one colour group", () => {
  // a 1 x 1 quad and a 3 x 1 quad (two triangles each)
  const pos = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 3, 0, 1, 3, 1, 1, 0, 1, 1];
  const index = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  const p = prepareGeometry(pos, null, index);
  assert.equal(p.polys.length, 4);
  assert.deepEqual(p.face, [0, 1, 1, 1]);
});

test("affineFromTriangles maps the texture triangle onto the screen one", () => {
  const m = affineFromTriangles([10, 20, 30, 20, 10, 60], [0, 0, 1, 0, 0, 1]);
  const at = (u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
  assert.deepEqual(at(1, 0), [30, 20]);
  assert.deepEqual(at(0, 1), [10, 60]);
  assert.ok(Math.abs(linearToSrgb(1) - 1) < 1e-9);
});

test("DepthBuffer hides a line behind a face and keeps one in front", () => {
  const d = new DepthBuffer(2);
  d.resize(100, 100);
  d.fill([0, 0, 100, 0, 100, 100, 0, 100], [10, 10, 10, 10]);
  assert.equal(d.visibleSpans(10, 50, 20, 90, 50, 20).length, 0);
  assert.deepEqual(d.visibleSpans(10, 50, 5, 90, 50, 5), [[0, 1]]);
  d.clear(0, 0, 100, 100);
  assert.deepEqual(d.visibleSpans(10, 50, 20, 90, 50, 20), [[0, 1]]);
});
