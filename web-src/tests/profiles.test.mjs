import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clean, DEFAULT_PROFILE } from "../js/profiles.js";

// the browser tests use their own profiles: here the real file, which the admin changes («Pubblica per tutti»)
test("data/profiles.json: the simple game's profile is there and every profile is well formed", () => {
  const all = JSON.parse(readFileSync(new URL("../data/profiles.json", import.meta.url), "utf8"));
  assert.ok(all[DEFAULT_PROFILE]);
  for (const [name, p] of Object.entries(all)) assert.deepEqual(clean(p, name), p);
});
