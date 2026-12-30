// «Privacy e cookie»: what it says stays true (what the game keeps, who it talks to) and is the same in every language.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { LANGUAGES } from "../js/languages.js";
import { KEPT, LINKS, PREFIX } from "../js/privacy/facts.js";
import { TEXTS, piecesOf } from "../js/privacy/texts.js";

const src = new URL("../src/", import.meta.url);
const code = readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith(".ts") && !f.startsWith("privacy/")).map((f) => [f, readFileSync(new URL(f, src), "utf8")]);

test("every thing kept in the browser is in the table of the page", () => {
  const keys = Object.values(KEPT).flat(), used = new Set();
  for (const [f, text] of code)
    for (const [, key] of text.matchAll(/["'`](kuedro\.(?!it\b|myqnapcloud)[\w.@]+)/g)) {
      const known = keys.find((k) => (/[.@]$/.test(k) ? key.startsWith(k) : k === key));
      assert.ok(known, `${f}: «${key}» is not in KEPT (src/privacy/facts.ts)`);
      used.add(known);
    }
  assert.deepEqual(keys.filter((k) => !used.has(k)), [], "no longer kept");
  assert.ok(keys.every((k) => k.startsWith(PREFIX)));
});

test("no cookies but the ones of the statistics, which analytics.ts deletes, and no other sites than the ones the page tells", () => {
  const hosts = new Set();
  for (const [f, text] of code) {
    if (f !== "analytics.ts") assert.doesNotMatch(text, /document\.cookie|cookieStore|indexedDB/, f);
    for (const [, host] of text.matchAll(/https?:\/\/([\w.-]+)/g)) if (host !== "www.w3.org") hosts.add(host); // the name of SVG, never asked for
  }
  assert.deepEqual([...hosts].sort(), ["accounts.google.com", "connect.facebook.net", "kuedro.myqnapcloud.com", "mitchpisa76.github.io", "www.googletagmanager.com", "www.kuedro.it"]);
});

/** The parts of a text, with the links and the {values} of each line instead of its words. */
const shape = (x) => (typeof x === "string" ? [...x.matchAll(/\]\((\w+)\)|(\{\w+\})/g)].map((m) => m[1] ?? m[2]).sort()
  : Array.isArray(x) ? x.map(shape) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, shape(v)])));
test("the same in every language of the game, with links that are there", () => {
  assert.deepEqual(Object.keys(TEXTS).sort(), LANGUAGES.map((l) => l.id).sort());
  for (const [id, text] of Object.entries(TEXTS)) assert.deepEqual(shape(text), shape(TEXTS.it), id);
  const links = Object.values(TEXTS.it.parts).flatMap((p) => p.lines).concat(TEXTS.it.controller.lines).flatMap(piecesOf).filter((p) => typeof p !== "string");
  assert.deepEqual(new Set(links.map((l) => l.link)), new Set(Object.keys(LINKS)));
  assert.ok(links.every((l) => !/[{}]/.test(l.text)));
});
