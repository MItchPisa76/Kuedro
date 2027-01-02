// The rules of offers.json (own ads, codes, bundles) and what each platform allows. No Node and no page here: the editor and
// dress.mjs share it. What comes out of offersFor() is what the game reads: contract.ts.
// The form of game.json and distribution.json is of game-distribution-template, which checks them again when it packages.

/**
 * host: has an adapter in hosts/, so the platform's own ads can be turned on.
 * target: the page of the game there, as distribution.json wants it.
 * ownAds, links: whether our ads and links to shops are allowed there. why: shown in the editor.
 */
export const PLATFORMS = [
  { id: "web", name: "Il sito (GitHub Pages)", site: true, host: false, ownAds: true, links: true,
    why: "Per la pubblicità di una rete (per esempio Google) servono un account, il consenso dei giocatori e un adattatore in hosts/web.js." },
  { id: "itch", name: "itch.io", host: false, ownAds: true, links: true,
    target: { label: "Pagina su itch.io", example: "utente/gioco:html5", pattern: /^[\w-]+\/[\w-]+:[\w-]+$/ },
    extensions: "Un gioco nel browser su itch.io prende solo offerte libere e non ha estensioni da vendere a parte: i pacchetti stanno dentro il gioco, e quelli da sbloccare si aprono con un codice.",
    why: "itch.io non ha pubblicità sua e non vuole annunci invadenti: meglio pochi, o solo nel menu.", source: "https://itch.io/t/1756039/itchio-in-play-ads-policy" },
  { id: "crazygames", fullScreen: true, name: "CrazyGames", host: true, ownAds: false, links: false,
    why: "Ammette solo la pubblicità del suo SDK, attiva dal lancio completo, e vieta di promuovere altri giochi o siti.", source: "https://docs.crazygames.com/requirements/ads/" },
];

const ID = /^[a-z0-9][a-z0-9-]{0,79}$/, DAY = /^\d{4}-\d\d-\d\d$/, FIGURE = /^\d+x\d+x\d+-[\w-]+(\.\d+)?$/;
const PICTURE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
export const PICTURE_MAX = 300_000;
const CATALOG_PICTURE_MAX = 1024 * 1024; // what the catalogue accepts
const fail = (message) => { throw new Error(message); };
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const only = (o, keys, where) => { if (!isObject(o)) fail(`${where}: non valido`); for (const k of Object.keys(o)) if (!keys.includes(k)) fail(`${where}: campo sconosciuto «${k}»`); };
const words = (w, where) => { only(w, ["it", "en"], where); for (const l of ["it", "en"]) if (typeof w[l] !== "string" || !w[l].trim()) fail(`${where}: manca il testo in ${l === "it" ? "italiano" : "inglese"}`); };
const https = (link, where) => { let ok = false; try { ok = new URL(link).protocol === "https:"; } catch { /* not a link */ } if (!ok) fail(`${where}: il link deve iniziare con https://`); };
function days({ from, to }, where) {
  for (const d of [from, to]) if (d !== undefined && !(DAY.test(d) && !Number.isNaN(Date.parse(d)))) fail(`${where}: giorno non valido «${d}»`);
  if (from && to && from > to) fail(`${where}: finisce prima di iniziare`);
}
function platforms(list, where) {
  if (list !== undefined && (!Array.isArray(list) || !list.length || list.some((p) => !PLATFORMS.some((x) => x.id === p)))) fail(`${where}: piattaforme non valide`);
}
function ids(list, where) {
  if (!Array.isArray(list)) fail(`${where}: deve essere un elenco`);
  const seen = new Set();
  for (const x of list) { if (!isObject(x) || !ID.test(x.id ?? "") || seen.has(x.id)) fail(`${where}: id mancante, non valido o ripetuto «${x?.id}»`); seen.add(x.id); }
}

function figures(list, where) {
  if (!Array.isArray(list) || !list.length) fail(`${where}: non ha livelli`);
  for (const f of list) { only(f, ["code", "title"], where); if (!FIGURE.test(f.code ?? "") || typeof f.title !== "string" || !f.title.trim()) fail(`${where}: figura non valida «${f.title ?? f.code}»`); }
}

// ---- our own ads: everything that says where they come from is here

/** offers.json, adsFrom: the ads are those of the catalogue common to all the games (game-distribution-template, catalog/), not ownAds. */
export const CATALOG = "catalog";
/** The ads of a platform. sources.ads: { platform: its file ads/<platform>.json }, as the catalogue gives it: a public copy, the catalogue is private. */
export function adsOf(id, { offers, ads, game }) {
  if (offers.adsFrom !== CATALOG) return offers.ownAds.filter((a) => !a.platforms || a.platforms.includes(id));
  const file = ads?.[id];
  if (!file) fail(`Pubblicità: manca ads/${id}.json, la copia dal catalogo (workflow ads.yml di Kuedro_private)`);
  if (file.schemaVersion !== 1 || file.gameId !== game.id) fail(`ads/${id}.json: versione o gioco sbagliati`);
  validateAds(file.ownAds, CATALOG_PICTURE_MAX);
  return file.ownAds;
}
function validateAds(list, pictureMax = PICTURE_MAX) {
  ids(list, "Pubblicità personali");
  for (const ad of list) {
    const where = `Pubblicità «${ad.id}»`;
    only(ad, ["id", "on", "places", "title", "text", "button", "link", "picture", "from", "to", "weight", "platforms"], where);
    if (typeof ad.on !== "boolean") fail(`${where}: «on» deve essere true o false`);
    if (!Array.isArray(ad.places) || !ad.places.length || ad.places.some((p) => !["between", "menu"].includes(p))) fail(`${where}: scegli dove si vede`);
    words(ad.title, `${where}, titolo`); words(ad.text, `${where}, testo`); words(ad.button, `${where}, bottone`);
    https(ad.link, where); days(ad, where); platforms(ad.platforms, where);
    if (ad.picture !== undefined && (!PICTURE.test(ad.picture) || ad.picture.length > pictureMax)) fail(`${where}: immagine non valida o troppo grande`);
    if (ad.weight !== undefined && !(ad.weight > 0 && ad.weight <= 100)) fail(`${where}: il peso va da 1 a 100`);
  }
}

// ---- the devices: names and values as in the editor of PairOrBoom (src/level/devices.ts), with what Kuedro has

export const DEVICES = ["web", "android", "ios"];
/** As the game is without a choice. */
export const USUAL_DEVICE = { steer: "", hold: "free", title: 100, figure: 100, full: false, tip: false };
/** What has an effect on each: a page on an iPhone has no full screen, elsewhere no tip is needed. */
export const DEVICE_OPTIONS = { web: ["steer", "title", "figure"], android: ["steer", "title", "figure", "full", "hold"], ios: ["steer", "title", "figure", "tip"] };
/** Not below 30: the logo opens About, with the page on privacy. */
export const DEVICE_LIMITS = { title: [30, 100], figure: [100, 150] };
export const STEERS = { "": "Come nel profilo del gioco", gesti: "Gesti", bottoni: "Bottoni", sketchup: "SketchUp" };
export const HOLDS = { free: "Come si tiene il telefono", landscape: "Orizzontale" };
function validateDevices(devices) {
  if (devices === undefined) return;
  only(devices, DEVICES, "Dispositivi");
  for (const [kind, d] of Object.entries(devices)) {
    const where = `Dispositivi, ${kind}`;
    only(d, Object.keys(USUAL_DEVICE), where);
    if (!Object.hasOwn(STEERS, d.steer) || !Object.hasOwn(HOLDS, d.hold) || typeof d.full !== "boolean" || typeof d.tip !== "boolean") fail(`${where}: una scelta manca o non è valida`);
    for (const [key, [min, max]] of Object.entries(DEVICE_LIMITS)) if (!(d[key] >= min && d[key] <= max)) fail(`${where}: le grandezze vanno da ${min} a ${max}`);
    for (const key of Object.keys(USUAL_DEVICE)) if (!DEVICE_OPTIONS[kind].includes(key) && d[key] !== USUAL_DEVICE[key]) fail(`${where}: «${key}» lì non ha effetto`);
  }
}
/** What a platform gives: one with a full screen button of its own keeps it. */
const devicesFor = (platform, devices) => devices && (platform.fullScreen ? Object.fromEntries(Object.entries(devices).map(([k, d]) => [k, { ...d, full: false }])) : devices);

/** Throws, in Italian, at the first thing wrong; returns the offers unchanged. */
export function validateOffers(offers, game) {
  only(offers, ["schemaVersion", "gameId", "adsFrom", "ownAds", "codes", "bases", "bundles", "devices"], "offers.json");
  if (offers.schemaVersion !== 1 || offers.gameId !== game.id) fail("offers.json: versione o gioco sbagliati");
  if (offers.adsFrom !== undefined && offers.adsFrom !== CATALOG) fail(`offers.json: «adsFrom» può essere solo «${CATALOG}»`);
  validateAds(offers.ownAds);
  validateDevices(offers.devices);
  ids(offers.bundles, "Pacchetti");
  for (const b of offers.bundles) {
    const where = `Pacchetto «${b.id}»`;
    only(b, ["id", "name", "access", "shop", "figures"], where);
    words(b.name, where);
    if (!["free", "locked"].includes(b.access)) fail(`${where}: libero o da sbloccare`);
    if (b.shop !== undefined) https(b.shop, where);
    figures(b.figures, where);
  }
  // the levels of the base game on a platform; a platform that is not here has all those of the game
  if (offers.bases !== undefined && !isObject(offers.bases)) fail("Pacchetti base: non validi");
  for (const [id, base] of Object.entries(offers.bases ?? {})) {
    const where = `Pacchetto base di «${PLATFORMS.find((p) => p.id === id)?.name ?? fail(`Pacchetti base: piattaforma sconosciuta «${id}»`)}»`;
    only(base, ["figures", "bundle"], where);
    if (base.bundle === undefined) figures(base.figures, where);
    else if (base.figures !== undefined || !offers.bundles.some((b) => b.id === base.bundle)) fail(`${where}: il pacchetto «${base.bundle}» non c'è`);
  }
  if (!Array.isArray(offers.codes)) fail("Codici: deve essere un elenco");
  const hashes = new Set();
  for (const c of offers.codes) {
    const where = `Codice «${c?.note ?? c?.hash}»`;
    only(c, ["hash", "note", "gives", "from", "to", "platforms"], where);
    if (!/^[0-9a-f]{64}$/.test(c.hash ?? "") || hashes.has(c.hash)) fail(`${where}: impronta mancante o ripetuta`);
    hashes.add(c.hash);
    if (c.note !== undefined && typeof c.note !== "string") fail(`${where}: nota non valida`);
    only(c.gives, ["noAds", "bundles", "percent", "link"], where); days(c, where); platforms(c.platforms, where);
    const { noAds, bundles = [], percent, link } = c.gives;
    if (!noAds && !bundles.length && !percent) fail(`${where}: non dà niente`);
    for (const id of bundles) if (!offers.bundles.some((b) => b.id === id)) fail(`${where}: il pacchetto «${id}» non c'è`);
    if (percent !== undefined && !(Number.isInteger(percent) && percent > 0 && percent <= 100)) fail(`${where}: lo sconto va da 1 a 100`);
    if ((percent === undefined) !== (link === undefined)) fail(`${where}: uno sconto vuole il link alla pagina del negozio che lo applica`);
    if (link !== undefined) https(link, where);
  }
  return offers;
}

/** The levels of the base game on a platform, its own or those of a bundle used as it is; undefined: all those of the game. */
export function baseOf({ bases, bundles }, id) {
  const base = bases?.[id];
  return base && { figures: base.bundle ? bundles.find((b) => b.id === base.bundle).figures : base.figures };
}

/** The same bundles as packages of game.json, which the template wants to know. */
export const packagesOf = (offers) => offers.bundles.map((b) => ({ id: b.id, name: b.name.it }));

/**
 * The base game (platforms, ads, codes, its levels) of some files with the extensions (the bundles of levels, and where they go) of others:
 * the two can be published one at a time.
 */
export const joinParts = (base, extensions) => ({
  game: { ...base.game, packages: packagesOf(extensions.offers) },
  distribution: { ...base.distribution, platforms: Object.fromEntries(Object.entries(base.distribution.platforms).map(([id, p]) => [id, { ...p, packages: extensions.distribution.platforms[id].packages }])) },
  offers: { ...base.offers, bundles: extensions.offers.bundles },
  ...(base.ads && { ads: base.ads }),
});
/** The base game alone; a code that gave only bundles goes with them. */
export function onlyBase(sources) {
  const { platforms } = sources.distribution;
  const none = { offers: { bundles: [] }, distribution: { platforms: Object.fromEntries(Object.keys(platforms).map((id) => [id, { packages: {} }])) } };
  const s = joinParts(sources, none);
  const codes = s.offers.codes.map(({ gives: { bundles: _, ...gives }, ...c }) => ({ ...c, gives })).filter((c) => Object.keys(c.gives).length);
  // a base that is a bundle keeps its levels
  const { bases } = s.offers, own = bases && Object.fromEntries(Object.keys(bases).map((id) => [id, baseOf(sources.offers, id)]));
  return { ...s, offers: { ...s.offers, codes, ...(own && { bases: own }) } };
}

/** What is on for a platform: { ads: { every: 1, ... } }, with the values of game.json where none was chosen. */
export function modulesOf(game, choice) {
  const on = game.modules.filter((m) => choice?.modules?.[m.id]?.enabled);
  return Object.fromEntries(on.map((m) => [m.id, { ...Object.fromEntries(m.settings.map((s) => [s.key, s.default])), ...choice.modules[m.id].settings }]));
}

/** What the game gets on this platform. Throws when something chosen is not allowed or not built yet. */
export function offersFor(id, sources) {
  const { game, distribution, offers } = sources;
  validateOffers(offers, game);
  const platform = PLATFORMS.find((p) => p.id === id) ?? fail(`Piattaforma sconosciuta «${id}»`), { name } = platform;
  const choice = distribution.platforms[id], modules = modulesOf(game, choice);
  if (JSON.stringify(game.packages) !== JSON.stringify(packagesOf(offers))) fail("I pacchetti di game.json non sono quelli di offers.json: salvali insieme dall'editor");
  if (modules.ads && !platform.host) fail(`${name}: la sua pubblicità non si può ancora accendere. ${platform.why}`);
  if (modules["own-ads"] && !platform.ownAds) fail(`${name}: niente pubblicità personali. ${platform.why}`);
  if (choice?.target && platform.target && !platform.target.pattern.test(choice.target)) fail(`${name}: ${platform.target.label} non valida, scrivila come ${platform.target.example}`);
  const here = (x) => !x.platforms || x.platforms.includes(id);
  const bundles = offers.bundles.filter((b) => {
    const delivery = choice?.packages?.[b.id];
    if (delivery && delivery !== "bundled") fail(`${name}: il pacchetto «${b.id}» si può solo includere, scaricarlo dopo non è ancora possibile`);
    return delivery === "bundled";
  }).map(({ shop, ...b }) => ({ ...b, ...(shop && platform.links && { shop }) }));
  const codes = modules.codes ? offers.codes.filter(here).map(({ note, platforms: _, ...c }) => c) : [];
  if (!platform.links && codes.some((c) => c.gives.link)) fail(`${name}: non ammette link a un negozio, togli questa piattaforma dai codici con uno sconto`);
  for (const b of bundles) if (b.access === "locked" && !b.shop && !codes.some((c) => c.gives.bundles?.includes(b.id))) fail(`${name}: nessuno può sbloccare il pacchetto «${b.id}», manca un codice o un negozio`);
  const ownAds = modules["own-ads"] ? adsOf(id, sources).filter((a) => a.on).map(({ on, platforms: _, ...a }) => a) : [];
  const base = baseOf(offers, id), devices = devicesFor(platform, offers.devices), needed = Object.keys(modules).length > 0 || bundles.length > 0 || !!base || !!devices;
  return { needed, modules, offers: { schemaVersion: 1, gameId: game.id, ownAds, codes, ...(base && { base }), bundles, ...(devices && { devices }) } };
}

/** As the player's browser makes it (codeHash in js/distribution/offers.js): the code itself never goes in the file. */
export const cleanCode = (code) => code.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
export async function codeHash(gameId, code) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${gameId}:${cleanCode(code)}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** A code no one can guess: 12 signs, none that looks like another. */
export function newCode() {
  const SIGNS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", out = [];
  while (out.length < 12) for (const n of crypto.getRandomValues(new Uint8Array(24))) if (n < 248 && out.length < 12) out.push(SIGNS[n % 31]);
  return out.join("").replace(/(.{4})(?=.)/g, "$1-");
}
