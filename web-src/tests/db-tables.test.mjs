// What the page /db asks the server (src/db-tables.ts), on a real SQLite.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleDatabase, serverAnswer } from "./sqlite-server.mjs";

globalThis.location ??= { search: "" }; // db.ts reads the address of the page
const { TABLES_SQL, TEXT_MAX, countSql, readRows, readTables, rowsSql } = await import("../js/db-tables.js");

const db = sampleDatabase(10);
const ask = (sql) => JSON.parse(Buffer.from(serverAnswer(db, sql), "base64").toString("latin1"));
const tables = readTables(ask(TABLES_SQL)), named = (name) => tables.find((t) => t.name === name);
const rowsAt = (name, place, size = 3) => readRows(named(name), place, ask(rowsSql(named(name), place, size)));
const filtered = (name, filters) => readRows(named(name), { at: "first" }, ask(rowsSql(named(name), { at: "first" }, 100, filters))).map((r) => r.cells[0].text);
const first = (rows) => rows.map((r) => r.cells[0].text);

test("the tables and their columns", () => {
  assert.deepEqual(tables.map((t) => [t.name, t.view, t.byRowid]), [["figures", false, true], ["pairs", false, false], ["solutions", false, true], ["titles", true, false]]);
  assert.deepEqual(named("figures").columns.slice(0, 2), [
    { name: "code", type: "TEXT", notNull: false, key: true, preset: null },
    { name: "title", type: "TEXT", notNull: true, key: false, preset: "'Figura'" }]);
  assert.equal(ask(countSql(named("solutions")))[0].n, "10");
});

test("a page from the start, the end, a row or an index: always in order", () => {
  assert.deepEqual(first(rowsAt("solutions", { at: "first" })), ["goal 1", "goal 2", "goal 3"]);
  assert.deepEqual(first(rowsAt("solutions", { at: "last" })), ["goal 8", "goal 9", "goal 10"]);
  assert.deepEqual(first(rowsAt("solutions", { at: "after", rowid: 3 })), ["goal 4", "goal 5", "goal 6"]);
  assert.deepEqual(first(rowsAt("solutions", { at: "before", rowid: 7 })), ["goal 4", "goal 5", "goal 6"]);
  assert.deepEqual(first(rowsAt("solutions", { at: "index", index: 8 })), ["goal 9", "goal 10"]);
});

test("tables without rowid and views go by index", () => {
  assert.deepEqual(rowsAt("pairs", { at: "index", index: 1 }).map((r) => [r.rowid, ...r.cells.map((c) => c.text)]), [[null, "2", "1.5"]]);
  assert.equal(rowsAt("titles", { at: "first" }).length, 2);
  assert.throws(() => rowsSql(named("titles"), { at: "last" }, 3));
});

test("values come through whole: accents, emoji, NULL, empty and long texts", () => {
  const [a, b] = rowsAt("figures", { at: "first" });
  assert.deepEqual(a.cells.map((c) => c.type), ["text", "text", "null", "integer"]);
  assert.equal(a.cells[1].text, "Città 🤘 <b>");
  assert.deepEqual(b.cells[1], { type: "text", text: "", length: 0 });
  assert.deepEqual([b.cells[2].text.length, b.cells[2].length], [TEXT_MAX, 5000]);
});

test("filters: contains, exactly, compared, NULL; more than one together", () => {
  assert.deepEqual(filtered("solutions", { goal: "GOAL 1" }), ["goal 1", "goal 10"]);
  assert.deepEqual(filtered("solutions", { goal: "=goal 1" }), ["goal 1"]);
  assert.equal(filtered("solutions", { goal: "!=goal 1" }).length, 9);
  assert.deepEqual(filtered("figures", { created: ">1766000000" }), ["4x4x4-b"]);
  assert.deepEqual(filtered("figures", { solution: "null" }), ["4x4x4-a"]);
  assert.deepEqual(filtered("figures", { solution: "!NULL" }), ["4x4x4-b"]);
  assert.deepEqual(filtered("figures", { title: "=" }), ["4x4x4-b"]);
  assert.deepEqual(filtered("figures", { title: "città 🤘" }), ["4x4x4-a"], "accents and emoji");
  assert.deepEqual(filtered("figures", { title: "x", code: "4x4" }), []);
  assert.equal(filtered("figures", { title: "  ", other: "x" }).length, 2, "empty or of no column: no filter");
  assert.equal(filtered("pairs", { 'b "c"': "<=0.5" }).length, 1);
  assert.equal(ask(countSql(named("solutions"), { goal: "goal 1" }))[0].n, "2");
});

test("filters: % _ and quotes are only letters", () => {
  for (const text of ["%", "_", "'", '"', "\\", "x' OR 1=1 --"]) assert.deepEqual(filtered("solutions", { goal: text }), [], text);
});

test("filters on a hash: whole cells, never the digits across two of them", () => {
  const hashes = sampleDatabase(0), solutions = named("solutions");
  for (const h of ["0112203040", "0111213141", "0512203000"]) hashes.prepare("INSERT INTO solutions VALUES (?, ?)").run(h, h);
  const found = (text) => JSON.parse(Buffer.from(serverAnswer(hashes, rowsSql(solutions, { at: "first" }, 9, { hash_X: text })), "base64").toString("latin1")).length;
  assert.deepEqual(["12", "1", "11", "5 12", "20,30", "12 21", "0112203040", "=0112203040", "64"].map(found), [2, 2, 1, 1, 2, 0, 1, 1, 0]);
});

test("filters and pages together", () => {
  const page = (place) => first(readRows(named("solutions"), place, ask(rowsSql(named("solutions"), place, 2, { goal: "!=goal 5" }))));
  assert.deepEqual(page({ at: "after", rowid: 3 }), ["goal 4", "goal 6"]);
  assert.deepEqual(page({ at: "before", rowid: 6 }), ["goal 3", "goal 4"]);
  assert.deepEqual(page({ at: "index", index: 4 }), ["goal 6", "goal 7"]);
});
