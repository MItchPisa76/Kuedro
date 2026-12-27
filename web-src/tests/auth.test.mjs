// Who is in (src/auth.ts), with a server and a localStorage made up.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const kept = new Map();
globalThis.location = { search: "" };
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
let answer, sent;
globalThis.fetch = async (url, init = {}) => {
  sent = { url, ...init };
  if (!answer) throw new TypeError("off");
  return { ok: answer.status < 400, status: answer.status, json: async () => answer.body };
};
const { checkAccess, enter, jsonHeaders, leave } = await import("../js/auth.js");
const person = { email: "io@example.com", name: "Io", via: "google" };
const come = async () => { answer = { status: 200, body: { token: "t.1", person } }; return enter("google", "c"); };
beforeEach(() => { leave(); kept.clear(); });

test("a server not updated, or without the login, is open; also later when it is off", async () => {
  for (const a of [{ status: 404 }, { status: 200, body: { required: false } }]) {
    answer = a;
    assert.deepEqual(await checkAccess(), { state: "open", configured: false });
  }
  answer = null;
  assert.equal((await checkAccess()).state, "open");
});

test("a server that fails or is off, never seen before: not open", async () => {
  for (const a of [null, { status: 500 }, { status: 502 }]) { answer = a; assert.deepEqual(await checkAccess(), { state: "silent" }); }
});

test("once the login is set up, open is forgotten", async () => {
  answer = { status: 404 };
  await checkAccess();
  answer = { status: 200, body: { required: true, google: "g", facebook: null, person: null } };
  assert.deepEqual(await checkAccess(), { state: "out", google: "g", facebook: null });
  answer = null;
  assert.equal((await checkAccess()).state, "silent");
});

test("in: the token goes with what writes, a newer one takes its place, one not good goes away", async () => {
  assert.equal(jsonHeaders().Authorization, undefined);
  assert.deepEqual(await come(), { ok: true, person });
  assert.equal(jsonHeaders().Authorization, "Bearer t.1");
  answer = { status: 200, body: { required: true, person, token: "t.2" } };
  assert.deepEqual(await checkAccess(), { state: "in", person });
  assert.equal(sent.headers.Authorization, "Bearer t.1");
  assert.equal(jsonHeaders().Authorization, "Bearer t.2");
  answer = null;
  assert.deepEqual(await checkAccess(), { state: "in", person: null });
  answer = { status: 200, body: { required: true, google: "g", facebook: null, person: null } };
  assert.equal((await checkAccess()).state, "out");
  assert.equal(jsonHeaders().Authorization, undefined);
});

test("why one is not in", async () => {
  answer = { status: 403, body: { email: "altri@example.com" } };
  assert.deepEqual(await enter("facebook", "x"), { ok: false, why: "notAllowed", email: "altri@example.com" });
  assert.deepEqual(JSON.parse(sent.body), { accessToken: "x" });
  answer = { status: 401, body: {} };
  assert.deepEqual(await enter("google", "x"), { ok: false, why: "invalid" });
  answer = null;
  assert.deepEqual(await enter("google", "x"), { ok: false, why: "silent" });
});
