import { test } from "node:test";
import assert from "node:assert/strict";
import { newest, isProfiles, SOURCE, COPIES } from "../scripts/keep-profiles.mjs";

const bot = (date) => ({ author: "github-actions[bot]", date }), person = (date) => ({ author: "MItchPisa76", date });
const [WEB, WEBTS] = COPIES;

test("profiles.json: a published copy changed by a person after the source is kept", () => {
  assert.equal(newest({ [SOURCE]: person("2026-12-24T14:16:05Z"), [WEB]: person("2026-12-24T17:38:21Z"), [WEBTS]: person("2026-12-24T17:37:59Z") }), WEB);
  assert.equal(newest({ [SOURCE]: person("2026-12-24T14:16:05Z"), [WEB]: bot("2026-12-24T17:03:12Z"), [WEBTS]: person("2026-12-24T17:37:59Z") }), WEBTS);
});

test("profiles.json: else the source, also when the CI published after it", () => {
  assert.equal(newest({ [SOURCE]: person("2026-12-24T14:16:05Z"), [WEB]: bot("2026-12-24T18:58:56Z"), [WEBTS]: bot("2026-12-24T18:58:56Z") }), SOURCE);
  assert.equal(newest({ [SOURCE]: bot("2026-12-24T18:00:00Z"), [WEB]: person("2026-12-24T17:38:21Z"), [WEBTS]: null }), SOURCE);
});

test("profiles.json: only a file of profiles is taken", () => {
  assert.ok(isProfiles('{"semplice":{"name":"semplice","settings":{}}}'));
  for (const t of ["", "{", "[]", "{}", '{"a":1}', '{"a":{}}']) assert.ok(!isProfiles(t), t);
});
