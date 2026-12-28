// The languages: every text of the game has its translation in every file of src/lang/, and none is left over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { loadLanguage, pickLanguage, t } from "../js/i18n.js";
import { LANGUAGES } from "../js/languages.js";

const here = new URL("..", import.meta.url);
const read = (f) => readFileSync(new URL(f, here), "utf8");
/** The same in every language. */
const SAME = new Set(["Kuedro", "KUEDRO", "MItch", "🚧 Build · Test · Grow", "About", "."]);
/** Texts asked with t("…") or marked with msg("…"). */
function inCode() {
  const files = readdirSync(new URL("src/", here), { recursive: true }).map(String).filter((f) => f.endsWith(".ts") && !f.startsWith("lang/"));
  return files.flatMap((f) => [...read("src/" + f).matchAll(/\b(?:t|msg)\(("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1])));
}
/** What translatePage() finds in index.html: the text between two tags and the attributes, but for translate="no". */
function inPage() {
  const entities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"' };
  const out = [], skipped = [];
  for (const [, comment, close, tag, attributes, text] of read("index.html").matchAll(/(<!--.*?-->|<!DOCTYPE[^>]*>)|<(\/?)([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gs)) {
    if (comment) continue;
    if (text !== undefined) { if (!skipped.length && text.trim()) out.push(text.trim().replace(/&\w+;/g, (e) => entities[e] ?? e)); continue; }
    if (skipped.length) {
      if (tag === skipped[0]) { if (close) skipped.pop(); else skipped.push(tag); }
      continue;
    }
    if (close) continue;
    if (/translate="no"/.test(attributes) || ["script", "style"].includes(tag)) { skipped.push(tag); continue; }
    for (const [, value] of attributes.matchAll(/\s(?:title|aria-label|placeholder|alt)="([^"]+)"/g)) out.push(value);
  }
  return out;
}
export const texts = [...new Set([...inCode(), ...inPage()])].filter((x) => /\p{L}/u.test(x) && !SAME.has(x) && x !== "sviluppo");
const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join();

for (const l of LANGUAGES.filter((x) => x.words))
  test(`${l.name}: every text, with the same {values}`, async () => {
    const { default: words } = await import(l.words().href);
    assert.deepEqual(texts.filter((x) => !words[x]), [], "to translate in src/lang/");
    assert.deepEqual(Object.keys(words).filter((x) => !texts.includes(x)), [], "no longer in the game");
    for (const [x, y] of Object.entries(words)) assert.equal(holes(y), holes(x), x);
    assert.ok(read(l.flag).startsWith("<svg"));
  });

test("the language: the one asked for, then the browser's, then English", () => {
  assert.equal(pickLanguage([null, "de"], ["it-IT"]).id, "de");
  assert.equal(pickLanguage([null, null], ["pt-BR", "zh-TW", "en"]).id, "zh");
  assert.equal(pickLanguage(["xx", null], ["pt"]).id, "en");
});

test("Italian until another language is loaded; the {values} filled in", async () => {
  assert.equal(t("di {n}", { n: 3 }), "di 3");
  await loadLanguage(LANGUAGES.find((l) => l.id === "en"));
  assert.equal(t("di {n}", { n: 3 }), "of 3");
  await loadLanguage(LANGUAGES[0]);
  assert.equal(t("di {n}", { n: 3 }), "di 3");
});
