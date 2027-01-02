// Ads, codes and bundles of a distributed copy (src/distribution/offers.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { adIsDue, bundleGoals, cleanCode, codeHash, dayOf, findCode, giftsOf, pickAd, wordsIn } from "../js/distribution/offers.js";

const CUBE = "4x4x4-__________8";
const ad = (id, more = {}) => ({ id, places: ["between"], title: { it: id, en: id }, text: { it: "", en: "" }, button: { it: "Apri", en: "Open" }, link: "https://example.com", ...more });

test("an ad only after enough figures and enough time", () => {
  const rules = { every: 2, minutes: 3 }, now = 10 * 60_000;
  assert.equal(adIsDue({ finished: 1, last: 0 }, rules, now), false);
  assert.equal(adIsDue({ finished: 2, last: 0 }, rules, now), true);
  assert.equal(adIsDue({ finished: 2, last: now - 2 * 60_000 }, rules, now), false);
});

test("our ads: of their place, in their days, by weight", () => {
  const ads = [ad("a", { weight: 3 }), ad("b"), ad("menu", { places: ["menu"] }), ad("gone", { to: "2026-12-31" }), ad("soon", { from: "2027-02-01" })];
  const pick = (random, place = "between") => pickAd(ads, place, "2027-01-02", random)?.id;
  assert.deepEqual([pick(0), pick(0.74), pick(0.76), pick(0.999), pick(0.5, "menu")], ["a", "a", "b", "b", "menu"]);
  assert.equal(pickAd([ads[3]], "between", "2027-01-02", 0), null);
  assert.equal(pickAd([ads[3]], "between", "2026-12-31", 0)?.id, "gone", "its last day counts");
});

test("codes: however they are written, in their days; what they give stays", async () => {
  assert.equal(cleanCode(" abcd-efgh 2 "), "ABCDEFGH2");
  const offers = { schemaVersion: 1, gameId: "kuedro", ownAds: [], bundles: [], codes: [
    { hash: await codeHash("kuedro", "ESTATE-2027"), gives: { noAds: true, bundles: ["uno"] }, from: "2027-06-01", to: "2027-08-31" },
    { hash: await codeHash("other", "ALTRO"), gives: {} }] };
  const is = async (code, day) => (await findCode(offers, code, day)).is;
  assert.deepEqual([await is("estate 2027", "2027-07-01"), await is("estate2027", "2027-05-31"), await is("estate2027", "2027-09-01"), await is("ALTRO", "2027-07-01"), await is("", "2027-07-01")],
    ["good", "early", "late", "unknown", "unknown"]);
  const gifts = giftsOf(offers, [offers.codes[0].hash, "x"]);
  assert.deepEqual([gifts.noAds, [...gifts.bundles]], [true, ["uno"]]);
  assert.deepEqual(giftsOf(offers, []), { noAds: false, bundles: new Set() });
});

test("bundles: figures of 64 cubes, each one once", () => {
  const goals = bundleGoals([{ id: "uno", figures: [{ code: CUBE, title: "Cubo" }, { code: "bad", title: "x" }] }, { id: "due", figures: [{ code: CUBE, title: "Ancora" }] }]);
  assert.deepEqual(goals.map((g) => [g.title, g.bundle, g.cells.length]), [["Cubo", "uno", 64]]);
});

test("words and days", () => {
  assert.deepEqual(["it", "en", "ko"].map((l) => wordsIn({ it: "sì", en: "yes" }, l)), ["sì", "yes", "yes"]);
  assert.equal(dayOf(new Date(2027, 0, 2, 23, 59)), "2027-01-02");
});
