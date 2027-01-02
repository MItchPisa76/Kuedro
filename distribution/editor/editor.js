// The editor of the distribution: what each platform has, our ads, the codes, the bundles of levels. It reads the files of
// distribution/ and publishes the changed ones through the game's server (publish.js), or gives them back to put in their place when it cannot.
// It keeps no secret. The base game (platforms, ads, codes) and the extensions (the bundles) can be published one at a time.
// The rules are in ../rules.mjs, the same that stop a wrong file when the game is published.
import { CATALOG, DEVICES, DEVICE_LIMITS, DEVICE_OPTIONS, HOLDS, PICTURE_MAX, PLATFORMS, STEERS, USUAL_DEVICE, adsOf, baseOf, codeHash, joinParts, modulesOf, newCode, offersFor, packagesOf, validateOffers } from "../rules.mjs";
import { figurePicture } from "./figure-picture.js";
import { levelFacts } from "./level-facts.js";
import { allLevels, findLevels } from "./levels.js";
import { publishFiles, publishPlatform, readTargets } from "./publish.js";
import { requireLogin } from "../../web/js/gate.js";

// the login of /build, /db, /stats and /admin, from the published game. It is only a door: the files it reads are public, and it is
// GitHub that says who may change them
await requireLogin();

const UPLOAD = "https://github.com/MItchPisa76/Kuedro/upload/main/distribution";
const FILES = ["game", "distribution", "offers"], KEY = "kuedro.distribution.draft";
const $ = (id) => document.getElementById(id);
const text = (data) => JSON.stringify(data, null, 2) + "\n";

// from GitHub when the server can publish there: the site may be a few minutes behind
const targets = await readTargets();
const versions = Object.fromEntries(FILES.map((f) => [f, targets.files?.[f + ".json"]?.version]));
const canPublish = FILES.every((f) => versions[f]);
let online = Object.fromEntries(await Promise.all(FILES.map(async (f) => [f, canPublish ? JSON.parse(targets.files[f + ".json"].text) : await (await fetch(`../${f}.json`, { cache: "no-cache" })).json()])));
// the ads of the common catalogue, when they come from there: only to be looked at here
const ads = online.offers.adsFrom !== CATALOG ? undefined : Object.fromEntries(await Promise.all(PLATFORMS.filter((p) => p.ownAds).map(async ({ id }) => [id, await fetch(`../ads/${id}.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : undefined), () => undefined)])));
let draft = structuredClone(online), notice = "";
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? "null");
  // a draft made on files that have changed since would bring the old ones back
  if (kept && text(kept.from) === text(online)) { draft = kept.draft; notice = "Ho ritrovato le modifiche di prima, non ancora pubblicate. "; }
  else if (kept) { localStorage.removeItem(KEY); notice = "I file online sono cambiati: le modifiche di prima sono state scartate. "; }
} catch { /* starts from the files */ }

// ---------------------------------------------------------------- pieces of page

const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children.filter((c) => c != null)); return e; };
const field = (name, input, wide) => el("label", { className: "field" + (wide ? " wide" : "") }, name, input);
function write(name, value, set, { wide, ...props } = {}) {
  const input = el("input", { type: "text", ...props, value: value ?? "" });
  input.addEventListener("input", () => { set(props.type === "number" ? input.valueAsNumber : input.value.trim()); changed(); });
  return field(name, input, wide);
}
function tick(name, value, set, { disabled = false, redraw = false } = {}) {
  const input = el("input", { type: "checkbox", checked: value, disabled });
  input.addEventListener("change", () => { set(input.checked); changed(); if (redraw) draw(); });
  return el("label", { className: "check" + (disabled ? " off" : "") }, input, name);
}
function choose(name, options, value, set) {
  const input = el("select", {}, ...options.map(([id, label]) => new Option(label, id)));
  input.value = value;
  input.addEventListener("change", () => { set(input.value); changed(); draw(); });
  return field(name, input);
}
const button = (name, act, className = "") => { const b = el("button", { type: "button", textContent: name, className }); b.addEventListener("click", act); return b; };
const optional = (o, key) => (v) => { if (v) o[key] = v; else delete o[key]; };
const both = (name, words, wide) => [["it", "italiano"], ["en", "inglese"]].map(([l, label]) => write(`${name} (${label})`, words[l], (v) => { words[l] = v; }, { wide }));
const days = (o) => [write("Dal giorno (facoltativo)", o.from, optional(o, "from"), { type: "date" }), write("Fino al giorno (facoltativo)", o.to, optional(o, "to"), { type: "date" })];
/** Where it is valid: every platform when all are ticked. */
function places(o, allowed) {
  const now = () => o.platforms ?? PLATFORMS.map((p) => p.id);
  return PLATFORMS.map((p) => tick(p.name, now().includes(p.id) && allowed(p), (on) => {
    const list = PLATFORMS.map((x) => x.id).filter((id) => (id === p.id ? on : now().includes(id)));
    if (list.length === PLATFORMS.length) delete o.platforms; else o.platforms = list;
  }, { disabled: !allowed(p) }));
}
const freeId = (name, list) => {
  const base = name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "nuovo";
  let id = base;
  for (let n = 2; list.some((x) => x.id === id); n++) id = `${base}-${n}`;
  return id;
};
function removeFrom(list, item) { list.splice(list.indexOf(item), 1); changed(); draw(); }

// ---------------------------------------------------------------- the sections

function platformCard(p) {
  const { game, distribution, offers } = draft, choice = distribution.platforms[p.id];
  const allowed = { ads: p.host, "own-ads": p.ownAds, codes: true };
  const modules = game.modules.map((m) => {
    const chosen = choice.modules[m.id] ?? { enabled: false, settings: {} };
    const settings = m.settings.map((s) => {
      const value = chosen.settings[s.key] ?? s.default, set = (v) => { chosen.settings[s.key] = v; };
      return s.type === "boolean" ? tick(s.name, value, set) : write(s.name, value, set, { type: "number", min: s.min, max: s.max });
    });
    return el("div", {}, tick(m.name, chosen.enabled, (on) => { chosen.enabled = on; choice.modules[m.id] = chosen; }, { disabled: !allowed[m.id] && !chosen.enabled, redraw: true }),
      chosen.enabled && settings.length ? el("div", { className: "fields" }, ...settings) : null);
  });
  const bundles = offers.bundles.map((b) => tick(`Pacchetto «${b.name.it}»`, choice.packages[b.id] === "bundled", (on) => { if (on) choice.packages[b.id] = "bundled"; else delete choice.packages[b.id]; }));
  const why = el("small", {}, p.why, p.source ? el("span", {}, " ", el("a", { href: p.source, target: "_blank", rel: "noopener", textContent: "Regole" })) : null);
  const page = p.target ? el("div", { className: "fields" }, write(p.target.label, choice.target, (v) => { choice.target = v; }, { placeholder: p.target.example, wide: true })) : null;
  return el("section", { className: "card" }, el("div", { className: "row" }, el("h2", { textContent: p.name }),
    p.site ? el("small", { textContent: "Sempre pubblicato" }) : tick("Fai il pacchetto", choice.enabled, (on) => { choice.enabled = on; })), el("p", {}, why), page,
    el("h3", { textContent: "Pacchetto base" }), p.site ? el("small", { textContent: "Il gioco si pubblica da solo a ogni versione nuova. Qui si sceglie che cosa contiene." }) : null, ...baseLevels(p), ...modules,
    el("h3", { textContent: "Estensioni, se ne vuoi" }), p.extensions ? el("small", { textContent: p.extensions }) : null, ...(bundles.length ? bundles : [empty("Nessun pacchetto: si creano in «Pacchetti di livelli».")]),
    p.target ? platformButtons(p, choice) : null);
}
/** The levels of the base game on a platform: all those of the game, a bundle as it is, or the ones chosen one by one. */
function baseLevels(p) {
  const { offers } = draft, { bundles } = offers, base = offers.bases?.[p.id];
  const set = (to) => {
    if (to) (offers.bases ??= {})[p.id] = to;
    else if (offers.bases) { delete offers.bases[p.id]; if (!Object.keys(offers.bases).length) delete offers.bases; }
  };
  const others = PLATFORMS.filter((x) => x !== p && offers.bases?.[x.id]);
  const input = el("select", {}, new Option("Tutti quelli del gioco", "all"), ...bundles.map((b) => new Option(`Il pacchetto «${b.name.it}»`, `bundle ${b.id}`)),
    new Option("Li scelgo io", "own"), ...others.map((x) => new Option(`Copia da ${x.name}`, `copy ${x.id}`)));
  input.value = !base ? "all" : base.bundle ? `bundle ${base.bundle}` : "own";
  input.addEventListener("change", async () => {
    const [what, id] = input.value.split(" ");
    if (what === "all") set(null);
    else if (what === "bundle") set({ bundle: id });
    else if (what === "copy") set(structuredClone(offers.bases[id]));
    else if (base) set(structuredClone(baseOf(offers, p.id))); // from the bundle there was
    else {
      // from what the game has: one takes away, or adds
      try { set({ figures: (await allLevels()).levels.filter((l) => l.free).map(({ code, title }) => ({ code, title })) }); } catch { input.value = "all"; say("L'elenco dei livelli non si carica: riprova.", true); return; }
    }
    changed(); draw();
  });
  const choice = el("div", { className: "fields" }, field("Livelli", input));
  if (!base) return [choice];
  const note = el("small", { textContent: "Sono liberi per tutti. Gli altri livelli del gioco ci sono solo se li aggiungi con un'estensione." });
  if (base.bundle) return [choice, el("p", {}, note), el("ul", { className: "figures" }, ...baseOf(offers, p.id).figures.map((f) => el("li", {}, figurePicture(f.code), el("span", { className: "name", textContent: f.title }))))];
  const name = el("summary"), count = () => { name.textContent = `Livelli nel pacchetto base: ${base.figures.length}`; };
  count();
  const list = el("details", { open: !closedBases.has(p.id) }, name, note, levelPicker(`base ${p.id}`, base, count));
  list.addEventListener("toggle", () => { if (list.open) closedBases.delete(p.id); else closedBases.add(p.id); });
  return [choice, list];
}
const closedBases = new Set(); // the lists one shut, for when the page is drawn again
/** A platform that gets its package from here: the base game, or with its extensions. */
function platformButtons(p, choice) {
  if (!targets.ids.includes(p.id)) return el("p", {}, el("small", { textContent: `Per pubblicare su ${p.name} da qui serve il suo token sul server, in data/publish.json.` }));
  const go = async (extensions, all) => {
    if (changedFiles(draft).length) { say("Prima pubblica sul sito le modifiche, o scartale: il pacchetto si fa con i file pubblicati.", true); return; }
    if (!choice.enabled || !choice.target) { say(`${p.name}: serve «Fai il pacchetto» acceso e la pagina del gioco, poi pubblica le modifiche sul sito.`, true); return; }
    if (!confirm(`Pubblicare su ${p.name} ${extensions ? "il pacchetto base con le estensioni" : "il pacchetto base"}? Prende il posto di quello che c'è su ${choice.target}.`)) return;
    for (const b of all) b.disabled = true;
    say(`Avvio la pubblicazione su ${p.name}…`);
    const { url, wrong } = await publishPlatform(p.id, extensions);
    for (const b of all) b.disabled = false;
    if (wrong) { say(`${p.name}: non è partita, ${wrong}.`, true); return; }
    link(url, "Guarda come va");
    say(`${p.name}: avviata. Costruisce il gioco, lo controlla e lo carica: ci vuole qualche minuto.`);
  };
  const all = [button("Pubblica il pacchetto base", () => go(false, all), "main"), button("Pubblica con le estensioni", () => go(true, all))];
  all[1].disabled = !Object.keys(choice.packages).length;
  return el("div", { className: "row actions" }, ...all);
}

async function shrink(file) {
  const picture = await createImageBitmap(file), k = Math.min(1, 640 / Math.max(picture.width, picture.height));
  const canvas = el("canvas", { width: Math.round(picture.width * k), height: Math.round(picture.height * k) });
  canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.7, 0.5]) { const data = canvas.toDataURL("image/webp", quality); if (data.length <= PICTURE_MAX) return data; }
  throw new Error("L'immagine è troppo grande.");
}
function adCard(ad) {
  const list = draft.offers.ownAds, pick = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp" });
  pick.addEventListener("change", async () => {
    try { ad.picture = await shrink(pick.files[0]); changed(); draw(); } catch (e) { say(e.message, true); }
  });
  const place = (id, name) => tick(name, ad.places.includes(id), (on) => { ad.places = ["between", "menu"].filter((p) => (p === id ? on : ad.places.includes(p))); });
  return el("section", { className: "card" },
    el("div", { className: "row" }, el("h2", { textContent: ad.title.it || "Nuova pubblicità" }), tick("Accesa", ad.on, (on) => { ad.on = on; })),
    el("div", { className: "fields" }, ...both("Titolo", ad.title), ...both("Testo", ad.text, true), ...both("Bottone", ad.button),
      write("Link (https://…)", ad.link, (v) => { ad.link = v; }, { type: "url", wide: true }), ...days(ad),
      write("Peso (più alto, più spesso)", ad.weight ?? 1, (v) => { ad.weight = v; }, { type: "number", min: 1, max: 100 }), field("Immagine (facoltativa)", pick)),
    ad.picture ? el("div", { className: "row" }, el("img", { className: "picture", src: ad.picture, alt: "" }), button("Togli l'immagine", () => { delete ad.picture; changed(); draw(); })) : null,
    place("between", "Tra una partita e l'altra"), place("menu", "Nel menu delle figure"),
    el("p", {}, el("small", { textContent: "Su quali piattaforme:" })), ...places(ad, (p) => p.ownAds), button("Elimina", () => removeFrom(list, ad)));
}

/** The ads of the common catalogue, as they are on each platform: they are changed there. */
function catalogAds() {
  const cards = PLATFORMS.filter((p) => p.ownAds).map((p) => {
    let list, wrong = "";
    try { list = adsOf(p.id, { ...draft, ads }); } catch (e) { list = []; wrong = e.message; }
    return el("section", { className: "card" }, el("h2", { textContent: p.name }), wrong ? el("p", { className: "warn", textContent: wrong }) : list.length ? null : empty("Nessuna pubblicità."),
      el("ul", { className: "figures" }, ...list.map((a) => el("li", {}, a.picture ? el("img", { className: "picture", src: a.picture, alt: "" }) : null, el("span", { className: "name" }, a.title.it, el("br"), el("small", { textContent: a.link }))))));
  });
  return [el("p", { textContent: "Le pubblicità arrivano dal catalogo comune a tutti i giochi, nel repository del template: si cambiano lì. Dove e quanto spesso si vedono si sceglie in Piattaforme." }), ...cards];
}

const made = new Map(); // the codes made on this page, by hash: only here they can be read
function codeCard(code) {
  const { codes, bundles } = draft.offers, { gives } = code, plain = made.get(code.hash);
  return el("section", { className: "card" }, el("div", { className: "row" }, el("h2", { textContent: code.note || "Codice senza nota" }), button("Elimina", () => removeFrom(codes, code))),
    plain ? el("p", {}, el("span", { className: "code", textContent: plain }), el("br"), el("small", { textContent: "Copialo adesso: nel file va solo la sua impronta, e da lì non si può più leggere." }))
      : el("small", { textContent: `Impronta ${code.hash.slice(0, 12)}…` }),
    el("div", { className: "fields" }, write("Nota (è pubblica: non scriverci il codice)", code.note, optional(code, "note"), { wide: true }), ...days(code),
      write("Sconto in % (facoltativo)", gives.percent, (v) => optional(gives, "percent")(Number.isNaN(v) ? 0 : v), { type: "number", min: 1, max: 100 }),
      write("Pagina del negozio con lo sconto", gives.link, optional(gives, "link"), { type: "url" })),
    tick("Toglie la pubblicità", !!gives.noAds, optional(gives, "noAds")),
    ...bundles.map((b) => tick(`Sblocca «${b.name.it}»`, !!gives.bundles?.includes(b.id), (on) => {
      const list = bundles.map((x) => x.id).filter((id) => (id === b.id ? on : gives.bundles?.includes(id)));
      optional(gives, "bundles")(list.length ? list : null);
    })),
    el("p", {}, el("small", { textContent: "Dove vale:" })), ...places(code, () => true));
}
async function addCode(typed) {
  const plain = typed || newCode();
  if (typed && plain.replace(/[^\p{L}\p{N}]/gu, "").length < 6) { say("Un codice vuole almeno 6 lettere o numeri.", true); return; }
  const hash = await codeHash(draft.game.id, plain);
  if (draft.offers.codes.some((c) => c.hash === hash)) { say("Questo codice c'è già.", true); return; }
  made.set(hash, plain);
  draft.offers.codes.unshift({ hash, gives: { noAds: true } });
  changed(); draw();
}

/** A figure from the address of build.html («Copia link»): ?goal=mia-CODE&title=NAME. */
function figureOf(link) {
  const q = new URL(link).searchParams, code = q.get("goal")?.match(/^mia-(.+)$/)?.[1];
  if (!code) throw new Error("Serve il link di una figura, da «Copia link» di «Crea una figura».");
  return { code, title: q.get("title") || "Figura" };
}
const searches = new Map(); // what was typed in each bundle's list, for when the page is drawn again
/** The list of all the levels, to put in b (a bundle, or the base game of a platform) or take out. key: whose search it is; onChange: after one of them went in or out; onLevels: what is known of all the levels, when it comes. */
function levelPicker(key, b, onChange, onLevels = () => {}) {
  const search = searches.get(key) ?? { words: "", tag: "" };
  searches.set(key, search);
  const box = el("div", { className: "levels" }, el("p", { className: "muted", textContent: "Leggo i livelli…" }));
  const fill = async () => {
    let all;
    try { all = await allLevels(); } catch { box.replaceChildren(el("p", { textContent: "L'elenco dei livelli non si carica." }), button("Riprova", fill)); return; }
    onLevels(all.levels);
    const { levels, tags, missing, oldTags } = all, chosen = (l) => b.figures.some((f) => f.code === l.code);
    const words = el("input", { type: "search", value: search.words, placeholder: "Nome o tag" }), list = el("ul", { className: "figures pick" }), count = el("small", { role: "status" });
    const tag = el("select", {}, new Option("Tutti i tag", ""), ...tags.map((t) => new Option(t, t)));
    tag.value = tags.includes(search.tag) ? search.tag : "";
    const put = (l, on) => { if (on && !chosen(l)) b.figures.push({ code: l.code, title: l.title }); else if (!on) b.figures = b.figures.filter((f) => f.code !== l.code); };
    const addAll = button("Aggiungi tutti quelli trovati", () => { for (const l of findLevels(levels, search.words, search.tag)) put(l, true); changed(); onChange(); show(); });
    const show = () => {
      Object.assign(search, { words: words.value, tag: tag.value });
      const found = findLevels(levels, search.words, search.tag);
      count.textContent = `${found.length} di ${levels.length} livelli`;
      addAll.disabled = found.every(chosen);
      list.replaceChildren(...found.map((l) => {
        const others = draft.offers.bundles.filter((x) => x !== b && x.figures.some((f) => f.code === l.code)).map((x) => `«${x.name.it}»`);
        const row = tick("", chosen(l), (on) => { put(l, on); onChange(); show.buttons(); });
        row.append(figurePicture(l.code), el("span", {}, l.title, l.free ? el("b", { className: "badge", textContent: "già nel gioco", title: "È libero dove il pacchetto base ce l'ha, anche se lo metti in un pacchetto da sbloccare" }) : null, levelFacts(l.code, l.tags), others.length ? el("small", { textContent: `anche in ${others.join(", ")}` }) : null));
        return el("li", {}, row);
      }));
      if (!found.length) list.append(el("li", { className: "muted", textContent: "Nessun livello con questo nome e questo tag." }));
    };
    show.buttons = () => { addAll.disabled = findLevels(levels, search.words, search.tag).every(chosen); };
    words.addEventListener("input", show);
    tag.addEventListener("change", show);
    const warn = missing ? "Il server non risponde: mancano le figure create con «Crea una figura»." : oldTags ? "Il server non dà i tag: questi sono gli ultimi visti in questo browser." : "";
    box.replaceChildren(el("div", { className: "fields" }, field("Cerca per nome o tag", words), field("Solo con il tag", tag)),
      el("div", { className: "row" }, count, addAll), ...(warn ? [el("p", { className: "warn" }, warn + " ", button("Riprova", fill))] : []), list);
    box.refresh = show;
    show();
  };
  fill();
  return box;
}
function bundleCard(b) {
  const link = el("input", { type: "url", placeholder: "https://…?goal=mia-…" }), title = el("h3"), inside = el("ul", { className: "figures" });
  let tagsOf = new Map(); // by code, once the levels are read
  const showInside = () => {
    title.textContent = `Livelli nel pacchetto: ${b.figures.length}`;
    inside.replaceChildren(...b.figures.map((f) => el("li", {}, figurePicture(f.code), el("span", { className: "name" }, f.title, levelFacts(f.code, tagsOf.get(f.code))), button("Togli", () => { b.figures.splice(b.figures.indexOf(f), 1); changed(); showInside(); picker.refresh?.(); }))));
  };
  const picker = levelPicker(b.id, b, () => showInside(), (levels) => { tagsOf = new Map(levels.map((l) => [l.code, l.tags])); showInside(); });
  showInside();
  const add = () => { try { const f = figureOf(link.value); if (b.figures.some((x) => x.code === f.code)) { say("Questa figura c'è già.", true); return; } b.figures.push(f); changed(); draw(); } catch (e) { say(link.value && e.message.startsWith("Serve") ? e.message : "Il link non è valido.", true); } };
  return el("section", { className: "card" }, el("div", { className: "row" }, el("h2", { textContent: b.name.it || "Nuovo pacchetto" }), button("Elimina", () => {
    // a base game that was this bundle keeps its levels
    for (const base of Object.values(draft.offers.bases ?? {})) if (base.bundle === b.id) { delete base.bundle; base.figures = structuredClone(b.figures); }
    for (const c of Object.values(draft.distribution.platforms)) delete c.packages[b.id];
    for (const { gives } of draft.offers.codes) { gives.bundles = gives.bundles?.filter((id) => id !== b.id); if (!gives.bundles?.length) delete gives.bundles; }
    removeFrom(draft.offers.bundles, b);
  })),
    el("div", { className: "fields" }, ...both("Nome", b.name), choose("Accesso", [["free", "Libero per tutti"], ["locked", "Da sbloccare"]], b.access, (v) => { b.access = v; }),
      write("Dove si compra (facoltativo)", b.shop, optional(b, "shop"), { type: "url" })),
    title, inside, el("h3", { textContent: "Tutti i livelli" }), picker,
    el("details", {}, el("summary", { textContent: "Una figura che non è nell'elenco" }), field("Il suo link, da «Copia link» di «Crea una figura»", link, true), el("p", {}, button("Aggiungi la figura", add))));
}

/** With no bundle yet the list of the levels is there all the same: the first one chosen starts a bundle. */
function firstBundle() {
  const b = { id: "pacchetto-1", name: { it: "Pacchetto 1", en: "Pack 1" }, access: "locked", figures: [] };
  return el("section", { className: "card" }, el("h2", { textContent: "Tutti i livelli" }),
    el("p", { className: "muted", textContent: "Non c'è ancora nessun pacchetto: scegli un livello e ne nasce uno, a cui poi cambi il nome. In Piattaforme si sceglie dove includerlo." }),
    levelPicker(b.id, b, () => { draft.offers.bundles.push(b); changed(); draw(); }));
}
// ---- the devices, a tab for each, as in the editor of PairOrBoom

const DEVICE_TABS = { web: ["Web", "Il gioco nel browser di un computer o di un tablet."], android: ["Android", "I telefoni Android."], ios: ["iOS", "Gli iPhone."] };
let kind = "web";
function devicesCard() {
  const { offers } = draft, now = offers.devices?.[kind] ?? USUAL_DEVICE;
  // one left as always is not written
  const set = (change) => {
    const d = { ...(offers.devices?.[kind] ?? USUAL_DEVICE), ...change }, usual = Object.keys(d).every((k) => d[k] === USUAL_DEVICE[k]);
    offers.devices = Object.fromEntries(DEVICES.flatMap((k) => { const v = k === kind ? (usual ? null : d) : offers.devices?.[k]; return v ? [[k, v]] : []; }));
    if (!Object.keys(offers.devices).length) delete offers.devices;
  };
  const size = (key, name) => {
    const [min, max] = DEVICE_LIMITS[key], out = el("output", { textContent: `${now[key]}%` }), input = el("input", { type: "range", min, max, step: 5, value: now[key] });
    input.addEventListener("input", () => { out.textContent = `${input.value}%`; set({ [key]: input.valueAsNumber }); changed(); });
    return field(name, el("span", { className: "range" }, input, out));
  };
  const note = (words) => el("p", {}, el("small", { textContent: words }));
  const rows = {
    steer: () => [choose("Come si muovono i pezzi all'inizio", Object.entries(STEERS), now.steer, (steer) => set({ steer })), note("I nuovi giocatori iniziano così su questo dispositivo. Chi ha già scelto nelle impostazioni ⚙ tiene la sua scelta.")],
    title: () => [size("title", "Grandezza del logo")],
    figure: () => [size("figure", "Grandezza della figura"), note("Quanto è vicina quando si apre il gioco. Poi ognuno la avvicina o la allontana.")],
    full: () => [tick("Schermo intero, senza la barra degli indirizzi", now.full, (full) => set(full ? { full } : { full, hold: "free" }), { redraw: true }), note("Comincia al primo tocco. Chi ne esce non ci torna finché non riapre il gioco. CrazyGames ha il suo bottone, lì non si usa.")],
    hold: () => [choose("Schermo mentre si gioca", Object.entries(HOLDS), now.hold, (hold) => set({ hold })), note("In orizzontale solo con lo schermo intero acceso: il browser non lo permette altrimenti.")],
    tip: () => [tick("Un suggerimento per togliere la barra degli indirizzi", now.tip, (tip) => set({ tip })), note("Un iPhone mostra il gioco senza la barra solo se lo si apre dalla schermata Home. Il suggerimento, nella finestra delle figure, spiega come.")],
  };
  const tabs = el("div", { className: "row" }, ...DEVICES.map((d) => {
    const b = button(DEVICE_TABS[d][0], () => { kind = d; draw(); });
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(d === kind));
    return b;
  }));
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Dispositivi");
  return el("section", { className: "card devices" }, tabs, el("p", { textContent: DEVICE_TABS[kind][1] }), ...DEVICE_OPTIONS[kind].filter((k) => k !== "hold" || now.full).map((k) => el("div", { className: "option" }, ...rows[k]())),
    el("div", { className: "row actions" }, button("Torna ai valori di base", () => { set(USUAL_DEVICE); changed(); draw(); })));
}
const empty = (words) => el("p", { className: "muted", textContent: words });
const SECTIONS = {
  Piattaforme: () => PLATFORMS.map(platformCard),
  Dispositivi: () => [el("p", { textContent: "Com'è il gioco su ogni tipo di dispositivo, su tutte le piattaforme." }), devicesCard()],
  "Pubblicità personali": () => (ads ? catalogAds() : [el("p", {}, button("Nuova pubblicità", () => {
    const list = draft.offers.ownAds;
    list.unshift({ id: freeId(`annuncio-${new Date().toISOString().slice(0, 10)}`, list), on: true, places: ["between", "menu"], title: { it: "", en: "" }, text: { it: "", en: "" }, button: { it: "Scopri", en: "Find out" }, link: "" });
    changed(); draw();
  }, "main")), ...(draft.offers.ownAds.length ? draft.offers.ownAds.map(adCard) : [empty("Nessuna pubblicità. Si vedono solo dove «Pubblicità personali» è accesa in Piattaforme.")])]),
  "Codici sconto": () => {
    const typed = el("input", { type: "text", placeholder: "Vuoto: lo inventa l'editor", maxLength: 40, autocomplete: "off" });
    return [el("div", { className: "card" }, field("Il tuo codice (facoltativo). Una parola facile si può indovinare", typed), el("p", {}, button("Nuovo codice", () => addCode(typed.value.trim()), "main")),
      el("small", { textContent: "Lo stesso codice vale per chiunque lo conosca, quante volte si vuole." })),
      ...(draft.offers.codes.length ? draft.offers.codes.map(codeCard) : [empty("Nessun codice.")])];
  },
  "Pacchetti di livelli": () => [el("p", {}, button("Nuovo pacchetto", () => {
    const list = draft.offers.bundles, name = prompt("Come si chiama il pacchetto?")?.trim();
    if (!name) return;
    const id = freeId(name, list);
    list.unshift({ id, name: { it: name, en: name }, access: "locked", figures: [] });
    changed(); draw();
  }, "main")), ...(draft.offers.bundles.length ? draft.offers.bundles.map(bundleCard) : [firstBundle()])],
};
let open = Object.keys(SECTIONS)[0];
function draw() {
  $("tabs").replaceChildren(...Object.keys(SECTIONS).map((name) => {
    const b = button(name, () => { open = name; draw(); });
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(name === open));
    return b;
  }));
  $("panel").replaceChildren(...SECTIONS[open]());
}

// ---------------------------------------------------------------- checks, saving

function say(words, wrong = false) { $("status").textContent = words; $("status").classList.toggle("wrong", wrong); }
const link = (href, name) => Object.assign($("upload"), { href, textContent: name, hidden: false });
const changedFiles = (now) => FILES.filter((f) => text(now[f]) !== text(online[f]));
const PARTS = { base: "Pacchetto base", extensions: "Estensioni" }, parts = { base: true, extensions: true };
/** The files with only the parts one wants to publish now. */
const chosenFiles = () => joinParts(parts.base ? draft : online, parts.extensions ? draft : online);
/** The first thing wrong in some files, or "". */
function problem(now) {
  try {
    validateOffers(now.offers, now.game);
    for (const p of PLATFORMS) {
      const choice = now.distribution.platforms[p.id];
      for (const [id, values] of Object.entries(modulesOf(now.game, choice)))
        for (const s of now.game.modules.find((m) => m.id === id).settings)
          if (s.type === "number" && !(values[s.key] >= s.min && values[s.key] <= s.max)) throw new Error(`${p.name}, ${s.name}: da ${s.min} a ${s.max}`);
      offersFor(p.id, { ...now, ads });
    }
    return "";
  } catch (e) { return e.message; }
}
function changed() {
  draft.game.packages = packagesOf(draft.offers);
  const any = changedFiles(draft).length > 0;
  // with changes in one part only there is nothing to choose
  const both = [joinParts(draft, online), joinParts(online, draft)].every((x) => changedFiles(x).length);
  if (!both) parts.base = parts.extensions = true;
  $("parts").hidden = !both;
  $("parts").replaceChildren(...(both ? Object.entries(PARTS).map(([id, name]) => tick(name, parts[id], (on) => { parts[id] = on; })) : []));
  const now = chosenFiles(), files = changedFiles(now), wrong = files.length ? problem(now) : "";
  try { if (any) localStorage.setItem(KEY, JSON.stringify({ from: online, draft })); else localStorage.removeItem(KEY); } catch { /* only until the page is left */ }
  $("publish").disabled = $("save").disabled = !files.length || !!wrong;
  $("publish").hidden = !canPublish;
  $("save").hidden = canPublish;
  $("discard").disabled = !any;
  $("upload").hidden = true;
  if (wrong) say("Da sistemare. " + wrong, true);
  else say(notice + (files.length ? `Da ${canPublish ? "pubblicare" : "scaricare"}: ${files.map((f) => f + ".json").join(", ")}.` : any ? "Scegli che cosa pubblicare." : "Nessuna modifica: questi sono i file online.") + (canPublish ? "" : ` «Pubblica» non è pronto: ${targets.wrong ?? "mancano dei file su GitHub"}.`));
  notice = "";
}
$("publish").addEventListener("click", async () => {
  const now = structuredClone(chosenFiles()), files = changedFiles(now);
  $("publish").disabled = $("discard").disabled = true;
  $("panel").inert = $("parts").inert = true; // what is typed meanwhile would be neither here nor there
  $("upload").hidden = true;
  say("Pubblico…");
  const { url, versions: newer, wrong } = await publishFiles(Object.fromEntries(files.map((f) => [f + ".json", { text: text(now[f]), version: versions[f] }])));
  $("panel").inert = $("parts").inert = false;
  if (wrong) {
    $("publish").disabled = $("discard").disabled = $("save").hidden = false;
    say(`Non pubblicato: ${wrong}. Le modifiche restano qui, e si possono scaricare.`, true);
    return;
  }
  for (const f of FILES) versions[f] = newer[f + ".json"] ?? versions[f];
  online = now;
  notice = "Pubblicato: il sito si aggiorna da solo in pochi minuti. ";
  changed();
  link(url, "Vedi su GitHub");
});
$("save").addEventListener("click", () => {
  const now = chosenFiles(), files = changedFiles(now);
  for (const f of files) {
    const url = URL.createObjectURL(new Blob([text(now[f])], { type: "application/json" }));
    el("a", { href: url, download: f + ".json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  link(UPLOAD, "Caricali su GitHub");
  say(`Scaricati ${files.map((f) => f + ".json").join(", ")}. Caricali tutti insieme su GitHub, con gli stessi nomi: il sito si aggiorna da solo.`);
});
$("discard").addEventListener("click", () => { draft = structuredClone(online); made.clear(); searches.clear(); changed(); draw(); });
draw();
changed();
