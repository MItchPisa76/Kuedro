// The distribution: node --test distribution/distribution.test.mjs
// GAME: the folder of a built game to check against; without it, the one published in web/.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assemble } from "./assemble.mjs";
import { dress, readSources } from "./dress.mjs";
import { keepOnlyBase } from "./only-base.mjs";
import { PLATFORMS, codeHash, CATALOG, USUAL_DEVICE, joinParts, newCode, offersFor, onlyBase, packagesOf, validateOffers } from "./rules.mjs";

const root = await mkdtemp(join(tmpdir(), "kuedro-distribution-"));
after(() => rm(root, { recursive: true, force: true }));
const game = process.env.GAME ? resolve(process.env.GAME) : fileURLToPath(new URL("../web", import.meta.url));
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const real = await readSources();
const both = (x) => ({ it: x, en: x });
const ad = { id: "libro", on: true, places: ["menu"], title: both("T"), text: both("X"), button: both("B"), link: "https://www.kuedro.it/" };
const bundle = { id: "extra", name: both("Extra"), access: "locked", figures: [{ code: "4x4x4-__________8", title: "Cubo" }] };
const code = { hash: await codeHash("kuedro", "APRITI"), note: "amici", gives: { bundles: ["extra"] } };
/** The real files with these things in them. */
function sources({ ownAds = [], codes = [], bundles = [], on = {} } = {}) {
  const s = structuredClone(real);
  s.offers = { schemaVersion: 1, gameId: "kuedro", ownAds, codes, bundles };
  s.game.packages = packagesOf(s.offers);
  for (const c of Object.values(s.distribution.platforms)) Object.assign(c, { enabled: false, modules: {}, packages: {} });
  for (const [id, { modules = [], packages = {} }] of Object.entries(on))
    Object.assign(s.distribution.platforms[id], { enabled: true, packages, modules: Object.fromEntries(modules.map((m) => [m, { enabled: true, settings: {} }])) });
  return structuredClone(s);
}
/** A game as npm run build leaves it, for what is looked at here. */
async function built(name) {
  const at = join(root, name);
  for (const d of ["dist", "dist-webts"]) {
    await mkdir(join(at, d, "js"), { recursive: true });
    await writeFile(join(at, d, "index.html"), '<!DOCTYPE html>\n<html lang="it"><body></body></html>');
    await writeFile(join(at, d, "js/webgl-check.js"), 'export const to = "../webTS/";');
    await writeFile(join(at, d, "js/figures.js"), "export const CUBES = 64; export const decodeFigure = (c) => (c.startsWith('4x4x4') ? Array(64) : null);");
  }
  await writeFile(join(at, "package.json"), '{"version":"1.2.3"}');
  return at;
}

test("the files of the repository are good for every platform", () => {
  for (const p of PLATFORMS) offersFor(p.id, real);
  assert.deepEqual(Object.keys(real.distribution.platforms).sort(), PLATFORMS.map((p) => p.id).sort());
});

test("what is wrong in offers.json is said", () => {
  const bad = (offers, message) => assert.throws(() => validateOffers({ schemaVersion: 1, gameId: "kuedro", ownAds: [], codes: [], bundles: [], ...offers }, real.game), message);
  bad({ ownAds: [{ ...ad, link: "http://x.it" }] }, /https/);
  bad({ ownAds: [{ ...ad, title: { it: "T", en: "" } }] }, /inglese/);
  bad({ ownAds: [{ ...ad, picture: "https://x.it/a.png" }] }, /immagine/);
  bad({ ownAds: [ad, ad] }, /ripetuto/);
  bad({ ownAds: [{ ...ad, from: "2027-02-01", to: "2027-01-01" }] }, /prima di iniziare/);
  bad({ codes: [{ ...code, gives: {} }] }, /non dà niente/);
  bad({ codes: [code] }, /«extra» non c'è/);
  bad({ codes: [{ ...code, gives: { percent: 20 } }] }, /negozio/);
  bad({ codes: [{ ...code, code: "APRITI" }] }, /sconosciuto/);
  bad({ bundles: [{ ...bundle, figures: [] }] }, /livelli/);
  bad({ bases: { itch: { figures: [] } } }, /itch.io.*livelli/);
  bad({ bases: { altrove: { figures: bundle.figures } } }, /sconosciuta/);
});

test("what a platform does not allow, or is not built yet, stops", () => {
  const bad = (id, options, message) => assert.throws(() => offersFor(id, sources(options)), message);
  bad("web", { on: { web: { modules: ["ads"] } } }, /non si può ancora/);
  bad("crazygames", { ownAds: [ad], on: { crazygames: { modules: ["own-ads"] } } }, /niente pubblicità personali/);
  bad("crazygames", { codes: [{ ...code, gives: { percent: 10, link: "https://x.it" } }], on: { crazygames: { modules: ["codes"] } } }, /negozio/);
  bad("itch", { bundles: [bundle], on: { itch: { packages: { extra: "download" } } } }, /includere/);
  bad("itch", { bundles: [bundle], on: { itch: { packages: { extra: "bundled" } } } }, /nessuno può sbloccare/);
  const away = sources();
  away.distribution.platforms.itch.target = "kuedro";
  assert.throws(() => offersFor("itch", away), /utente\/gioco/);
  const apart = sources({ bundles: [bundle] });
  apart.game.packages = [];
  assert.throws(() => offersFor("web", apart), /insieme/);
});

test("each platform gets only what is its own, without our notes", () => {
  const s = sources({ ownAds: [ad, { ...ad, id: "spenta", on: false }, { ...ad, id: "sito", platforms: ["web"] }], codes: [code], bundles: [{ ...bundle, shop: "https://x.it" }],
    on: { itch: { modules: ["own-ads", "codes"], packages: { extra: "bundled" } }, crazygames: { modules: ["codes"], packages: { extra: "bundled" } } } });
  const itch = offersFor("itch", s), crazy = offersFor("crazygames", s);
  assert.deepEqual([itch.offers.ownAds.map((a) => a.id), itch.offers.bundles[0].shop, crazy.offers.ownAds, crazy.offers.bundles[0].shop], [["libro"], "https://x.it", [], undefined]);
  assert.doesNotMatch(JSON.stringify(itch), /amici|"on"|platforms/);
  assert.deepEqual(itch.modules["own-ads"], { between: true, menu: true, every: 2, minutes: 5 });
});

test("the devices: only what has an effect on each, and the full screen of a platform that has its own", () => {
  const s = sources(), android = { ...USUAL_DEVICE, steer: "gesti", figure: 120, full: true, hold: "landscape" };
  assert.equal(offersFor("itch", s).needed, false);
  s.offers.devices = { android };
  assert.deepEqual(offersFor("itch", s).offers.devices, { android });
  assert.ok(offersFor("itch", s).needed);
  assert.equal(offersFor("crazygames", s).offers.devices.android.full, false);
  assert.deepEqual(onlyBase(s).offers.devices, { android });
  for (const wrong of [{ ios: android }, { web: { ...USUAL_DEVICE, figure: 900 } }, { web: { ...USUAL_DEVICE, title: 0 } }, { web: { ...USUAL_DEVICE, steer: "volante" } }, { tv: USUAL_DEVICE }, { web: {} }])
    assert.throws(() => validateOffers({ ...s.offers, devices: wrong }, s.game), /Dispositivi/);
});

test("our ads can come from the common catalogue, from one file for each platform", async () => {
  const folder = join(root, "catalogue"), s = sources({ ownAds: [{ ...ad, id: "vecchia" }], on: { itch: { modules: ["own-ads"] }, crazygames: {} } });
  await mkdir(join(folder, "ads"), { recursive: true });
  const write = (name, data) => writeFile(join(folder, name + ".json"), JSON.stringify(data));
  s.offers.adsFrom = CATALOG;
  for (const [name, data] of Object.entries(s)) await write(name, data);
  const shown = async () => offersFor("itch", await readSources(folder)).offers.ownAds;
  await assert.rejects(shown(), /ads\/itch.json/, "never the old ones by mistake");
  await write("ads/itch", { schemaVersion: 1, gameId: "kuedro", ownAds: [{ ...ad, id: "nuova", weight: 1 }] });
  const { on, ...plain } = ad;
  assert.deepEqual(await shown(), [{ ...plain, id: "nuova", weight: 1 }]);
  offersFor("crazygames", await readSources(folder));
  await keepOnlyBase(folder);
  assert.equal((await shown())[0].id, "nuova");
  await write("ads/itch", { schemaVersion: 1, gameId: "altro", ownAds: [] });
  await assert.rejects(shown(), /gioco sbagliati/);
});

test("the base game and the extensions can be taken apart", async () => {
  const old = sources({ codes: [code], bundles: [bundle], on: { itch: { modules: ["codes"], packages: { extra: "bundled" } } } });
  const now = sources({ ownAds: [ad], codes: [{ ...code, gives: { noAds: true, bundles: ["extra"] } }], bundles: [{ ...bundle, name: both("Altro") }, { ...bundle, id: "due" }], on: { itch: { modules: ["own-ads", "codes"], packages: { extra: "bundled", due: "bundled" } } } });
  assert.deepEqual(joinParts(now, now), now);
  const base = joinParts(now, old), extensions = joinParts(old, now);
  assert.deepEqual([base.offers.ownAds.length, base.offers.bundles, base.game.packages, base.distribution.platforms.itch.packages], [1, [bundle], old.game.packages, { extra: "bundled" }]);
  assert.deepEqual([extensions.offers.ownAds, extensions.offers.bundles.length, extensions.distribution.platforms.itch.modules["own-ads"]], [[], 2, undefined]);

  const folder = join(root, "copy");
  await mkdir(folder);
  now.offers.codes.push(...old.offers.codes);
  for (const [name, data] of Object.entries(now)) await writeFile(join(folder, name + ".json"), JSON.stringify(data));
  await keepOnlyBase(folder);
  const alone = await readSources(folder), { offers } = offersFor("itch", alone);
  assert.deepEqual([offers.bundles, offers.codes.map((c) => c.gives), offers.ownAds.length, alone.game.packages, alone.distribution.platforms.itch.packages], [[], [{ noAds: true }], 1, [], {}]);
});

test("a platform can have its own levels in the base game", async () => {
  const s = sources({ on: { itch: {}, crazygames: {} } });
  s.offers.bases = { itch: { figures: bundle.figures } };
  const itch = offersFor("itch", s), crazy = offersFor("crazygames", s);
  assert.deepEqual([itch.needed, itch.offers.base, crazy.needed, "base" in crazy.offers], [true, { figures: bundle.figures }, false, false]);
  assert.deepEqual(joinParts(s, sources()).offers.bases, s.offers.bases, "they go with the base game, not with the extensions");
  // or a bundle as it is
  const b = sources({ bundles: [bundle], on: { itch: {} } });
  b.offers.bases = { itch: { bundle: "extra" } };
  assert.deepEqual(offersFor("itch", b).offers.base, { figures: bundle.figures });
  assert.deepEqual(offersFor("itch", onlyBase(b)).offers, { ...offersFor("itch", b).offers, bundles: [] }, "also without the extensions");
  assert.throws(() => offersFor("itch", joinParts(b, sources())), /«extra» non c'è/);
  s.offers.bases.itch.figures = [{ code: "2x2x2-_w", title: "Piccola" }];
  await assert.rejects(dress(join(await built("small base"), "dist"), "itch", { sources: s }), /Piccola/);
});

test("nothing turned on: the folder stays as it is", async () => {
  const at = join(await built("plain"), "dist"), before = await readFile(join(at, "index.html"), "utf8");
  assert.equal(await dress(at, "web", { sources: sources({ ownAds: [ad], codes: [code], bundles: [bundle] }) }), false);
  assert.deepEqual([await readFile(join(at, "index.html"), "utf8"), (await readdir(at)).sort()], [before, ["index.html", "js"]]);
});

test("dressed again, a folder has only what is on now", async () => {
  const at = join(await built("again"), "dist"), before = await readFile(join(at, "index.html"), "utf8");
  const on = sources({ ownAds: [ad], on: { web: { modules: ["own-ads"] } } });
  await dress(at, "web", { sources: on });
  const first = await readFile(join(at, "index.html"), "utf8");
  assert.notEqual(first, before);
  await dress(at, "web", { sources: on });
  assert.equal(await readFile(join(at, "index.html"), "utf8"), first);
  await dress(at, "web", { sources: sources() });
  assert.deepEqual([await readFile(join(at, "index.html"), "utf8"), (await readdir(at)).sort()], [before, ["index.html", "js"]]);
});

test("a folder for each platform that is on, with its files and the version without WebGL inside", async () => {
  const s = sources({ codes: [code], bundles: [bundle], on: { crazygames: { modules: ["ads", "codes"], packages: { extra: "bundled" } }, itch: {} } }), out = join(root, "out");
  const source = await built("game");
  assert.deepEqual(await assemble(source, out, { sources: s }), [{ id: "itch", offers: false }, { id: "crazygames", offers: true }]);
  const at = join(out, "crazygames"), config = await json(join(at, "distribution-config.json"));
  assert.deepEqual([config.platform, config.version, config.modules.ads], ["crazygames", "1.2.3", { every: 1, minutes: 3, rewarded: true }]);
  assert.equal((await json(join(at, "offers.json"))).bundles.length, 1);
  await access(join(at, "host.js"));
  assert.match(await readFile(join(at, "index.html"), "utf8"), /<html data-distribution=".\/" lang="it">/);
  assert.match(await readFile(join(at, "canvas2d/index.html"), "utf8"), /data-distribution="..\/"/);
  for (const id of ["itch", "crazygames"]) assert.match(await readFile(join(out, id, "js/webgl-check.js"), "utf8"), /"canvas2d\/"/);
  assert.doesNotMatch(await readFile(join(out, "itch/index.html"), "utf8"), /data-distribution/);
  await assert.rejects(assemble(source, out, { sources: s }), /EEXIST/);
});

test("a figure without its 64 cubes stops", async () => {
  const s = sources({ codes: [code], bundles: [{ ...bundle, figures: [{ code: "2x2x2-_w", title: "Piccola" }] }], on: { itch: { modules: ["codes"], packages: { extra: "bundled" } } } });
  await assert.rejects(dress(join(await built("small"), "dist"), "itch", { sources: s }), /Piccola/);
});

test("codes: made at random, and with the same hash the game makes", async () => {
  assert.match(newCode(), /^([A-HJ-NP-Z2-9]{4}-){2}[A-HJ-NP-Z2-9]{4}$/);
  assert.notEqual(newCode(), newCode());
  const made = await import(pathToFileURL(join(game, "js/distribution/offers.js")).href);
  for (const c of ["APRITI", "abcd-2345 EFGH", "perché no?"]) assert.equal(await made.codeHash("kuedro", c), await codeHash("kuedro", c), c);
});
