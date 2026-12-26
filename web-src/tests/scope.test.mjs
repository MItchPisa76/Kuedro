// Which tests a change needs (scripts/test-scope.mjs) and the parts of the game (tests/modules.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { browserSections, changedPanels, planTests, reach, uses } from "../scripts/test-scope.mjs";
import { ALL, GAME, MODULES, PAGES, QUICK, QUICK_WEBTS, moduleOf } from "./modules.mjs";

const here = new URL("..", import.meta.url);
const list = (dir) => readdirSync(new URL(dir, here), { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => (f.parentPath + "/" + f.name).replace(/\/+/g, "/").slice(here.pathname.length));
const sections = Object.keys(browserSections());
const plan = (files, options) => planTests(files.map((f) => "web-src/" + f), options);
/** This file: it checks the modules, so it goes with every change. */
const SCOPE = "tests/scope.test.mjs";
const page = readFileSync(new URL("index.html", here), "utf8");

test("every file of the game is in one module, and every module's file is there", () => {
  const files = [...["src", "webts", "css", "data", "textures", "vendor", "scripts"].flatMap(list), ...readdirSync(here).filter((f) => f.endsWith(".html"))];
  for (const f of files) {
    const own = MODULES.filter((m) => m.files.some((x) => (x.endsWith("/") ? f.startsWith(x) : x === f)));
    assert.equal(own.length, 1, `${f}: in ${own.map((m) => m.name).join(", ") || "no module (add it to tests/modules.mjs)"}`);
  }
  for (const m of MODULES) for (const f of m.files) assert.doesNotThrow(() => (f.endsWith("/") ? list(f) : readFileSync(new URL(f, here))), `${m.name}: ${f}`);
});

test("the sections named by the modules are there, and each one is run by some module that is not for all", () => {
  for (const names of [GAME, QUICK, QUICK_WEBTS, ...Object.values(PAGES), ...MODULES.map((m) => m.sections)])
    if (names !== ALL) for (const n of names) assert.ok(sections.includes(n), n);
  const used = new Set(MODULES.filter((m) => m.sections !== ALL && m.sections !== GAME).flatMap((m) => m.sections));
  assert.deepEqual(sections.filter((s) => !used.has(s)), []);
  for (const m of MODULES) for (const id of m.panels ?? []) assert.ok(page.includes(`    <section id="${id}"`), id);
});

test("a module has a section for each page that uses it", () => {
  for (const [script, opens] of Object.entries(PAGES))
    for (const f of [...reach(script)].filter((x) => x.endsWith(".ts"))) {
      const m = moduleOf(f);
      assert.ok(m.sections === ALL || m.sections.some((s) => opens.includes(s)), `${f} (${m.name}) is used by ${script}: one of ${opens.join(", ")} is needed`);
    }
});

test("the modules of the game import only the ones loaded before them", () => {
  const order = uses("src/app.ts");
  for (const [i, f] of order.entries())
    for (const g of uses(f).filter((x) => x.startsWith("src/app/") && order.includes(x)))
      assert.ok(order.indexOf(g) < i, `${f} imports ${g}, which is loaded later: use later (src/app/links.ts)`);
  assert.deepEqual(list("src/app").filter((f) => !order.includes(f) && !/\/(links|state)\.ts$/.test(f)), [], "loaded by src/app.ts");
});

test("a part of the game: only its sections, and the logic tests that import it", () => {
  const photo = plan(["src/photo.ts"]);
  assert.deepEqual(new Set(photo.webgl), new Set(["foto", "foto-livelli", "foto-angoli", "foto-strati", "quadrato"]));
  assert.deepEqual(photo.webts, photo.webgl);
  assert.deepEqual(photo.unit, ["tests/game.test.mjs", SCOPE]);
  assert.deepEqual(plan(["src/db-page.ts"]), { ...plan(["src/db-page.ts"]), unit: [SCOPE], webgl: ["database"], webts: ["database"] });
  const two = plan(["src/db-page.ts", "src/history.ts"]);
  assert.deepEqual([new Set(two.webgl), two.unit], [new Set(["annulla", "database"]), ["tests/history.test.mjs", SCOPE]]);
});

test("what everything uses, or a file no one knows: all the tests", () => {
  for (const f of ["src/game.ts", "tests/e2e/harness.mjs", "package.json", "src/new-thing.ts"]) {
    const { unit, webgl, webts } = plan([f]);
    assert.deepEqual([webgl, webts], [sections, sections], f);
    assert.ok(unit.length > 15, f);
  }
  assert.deepEqual(planTests([".github/workflows/web.yml"]).webgl, sections);
  assert.deepEqual(plan(["src/history.ts"], { message: "Annulla [completi]" }).webgl, sections);
});

test("a test changed: only that one", () => {
  assert.deepEqual(plan(["tests/history.test.mjs"]).unit, ["tests/history.test.mjs", SCOPE]);
  assert.deepEqual(plan(["tests/history.test.mjs"]).webgl, []);
  assert.deepEqual(plan(["tests/e2e/jolly.mjs"]).webgl, ["jolly"]);
});

test("docs and the published copies: nothing; looks: the quick sections; webts/: only without WebGL", () => {
  assert.deepEqual(planTests(["web-src/CLAUDE.md", "web/js/app.js", "wordpress/README.md"]), { unit: [], webgl: [], webts: [], why: [] });
  assert.deepEqual(new Set(plan(["css/style.css"]).webgl), new Set(QUICK));
  assert.deepEqual(new Set(plan(["css/style.css"]).webts), new Set(QUICK_WEBTS));
  assert.deepEqual(new Set(plan(["index.html"], { message: "Logo [grafica]" }).webgl), new Set(QUICK));
  const canvas = plan(["webts/raster.ts"]);
  assert.deepEqual([canvas.webgl, canvas.webts, canvas.unit], [[], sections, ["tests/raster.test.mjs", SCOPE]]);
});

test("index.html: a change inside a panel is of that part only", () => {
  const edited = page.replace('id="photoPick"', 'id="photoPick" title="x"');
  assert.notEqual(edited, page);
  assert.deepEqual(changedPanels(page, edited), ["photoPanel"]);
  assert.equal(changedPanels(page, page.replace('id="goalBtn"', 'id="goalBtn" title="x"')), null);
  assert.ok(plan(["index.html"], { before: () => edited }).webgl.includes("foto-strati"));
  assert.ok(!plan(["index.html"], { before: () => edited }).webgl.includes("mouse"));
  assert.deepEqual(new Set(plan(["index.html"], { before: () => page.replace('id="goalBtn"', "") }).webgl), new Set(GAME));
});
