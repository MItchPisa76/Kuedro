// Which browser tests a push needs (scripts/test-scope.mjs): quick only for graphics, else all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { testScope, QUICK } from "../scripts/test-scope.mjs";

test("styles, images and docs only: the quick tests", () => {
  assert.equal(testScope(["web-src/css/style.css", "web-src/textures/kuedro_logo.png", "web-src/CLAUDE.md"]), "rapidi");
  assert.equal(testScope(["web-src/css/viewer.css", "web/index.html", "web_test/js/app.js"]), "rapidi");
});

test("any code, data, test or workflow: the whole suite", () => {
  for (const f of ["web-src/src/app.ts", "web-src/webts/three.ts", "web-src/data/goals.json", "web-src/tests/e2e.mjs",
    "web-src/scripts/build.mjs", "web-src/package.json", ".github/workflows/web.yml", "web-src/index.html"])
    assert.equal(testScope(["web-src/css/style.css", f]), "completi", f);
});

test("[grafica] counts the pages' markup as graphics, never the code", () => {
  assert.equal(testScope(["web-src/index.html", "web-src/css/style.css"], "Logo più grande [grafica]"), "rapidi");
  assert.equal(testScope(["web-src/index.html", "web-src/src/app.ts"], "Logo [grafica]"), "completi");
});

test("[completi] or nothing to judge: the whole suite", () => {
  assert.equal(testScope(["web-src/css/style.css"], "Colori [completi]"), "completi");
  assert.equal(testScope([]), "completi");
  assert.equal(testScope(["web/index.html"]), "completi");
});

test("the quick sections are few", () => {
  assert.ok(QUICK.webgl.length <= 5 && QUICK.webts.length <= 3);
});
