import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.location = { search: "" };
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
const { clean, DEFAULT_PROFILE, findProfile, saveLocalProfile, deleteLocalProfile } = await import("../js/profiles.js");

// the browser tests use their own profiles: here the real file
test("data/profiles.json: the simple game's profile is there and every profile is well formed", () => {
  const all = JSON.parse(readFileSync(new URL("../data/profiles.json", import.meta.url), "utf8"));
  assert.ok(all[DEFAULT_PROFILE]);
  for (const [name, p] of Object.entries(all)) assert.deepEqual(clean(p, name), p);
});

test("a profile is looked for in this browser, then in the table, then in the file", async () => {
  const p = (name, color) => ({ name, settings: {}, color, panel: [] });
  globalThis.fetch = async (url) => new Response(JSON.stringify(String(url).endsWith("/profiles") ? { a: p("a", "table"), b: p("b", "table") } : { b: p("b", "file"), c: p("c", "file") }));
  saveLocalProfile(p("a", "browser"));
  const color = async (name) => (await findProfile(name))?.color;
  assert.deepEqual([await color("a"), await color("b"), await color("c"), await color("d"), await color("toString")], ["browser", "table", "file", undefined, undefined]);
  deleteLocalProfile("a");
  assert.equal(await color("a"), "table");
});

test("without the server: the table's last answer, then the file", async () => {
  const again = await import("../js/profiles-db.js?again"); // as the page opened another time
  globalThis.fetch = async () => { throw new Error("off"); };
  assert.deepEqual(Object.keys(await again.tableProfiles()), ["a", "b"]);
  assert.equal(await again.sendProfile({ name: "x", settings: {}, panel: [] }), "silent");
  globalThis.fetch = async () => new Response("no such page", { status: 404 });
  assert.equal(await again.removeProfile("a"), "old");
});
