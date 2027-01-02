// The profile being played, what the browser keeps (`store`) and the settings of ⚙ (`settings`).
import { METHODS } from "../difficulty.js?v=e06e55ac1d";
import { requireLogin } from "../gate.js?v=e06e55ac1d";
import { DEFAULT_PROFILE, findProfile, importOldAdminChoices, ownKey } from "../profiles.js?v=e06e55ac1d";
import { LIGHT, WHITE, lightColor, lightLevel } from "../light.js?v=e06e55ac1d";
import { LOGO_GOLD, colorHex, logoColor, parseColor } from "../material.js?v=e06e55ac1d";
import { PLUGINS } from "../plugins.js?v=e06e55ac1d";
import { readKeys, writeKeys } from "../keys.js?v=e06e55ac1d";
import { FixedOptions } from "../level-options.js?v=e06e55ac1d";
import { LOOK, LOOK_NAME } from "./looks.js?v=e06e55ac1d";
import { state } from "./state.js?v=e06e55ac1d";
// The admin version (/admin) edits a profile of base settings, the simple game's unless ?profile= names another:
// every change is saved in it at once (section «profiles»). ?profile=name (or ~inline) plays with one:
// its settings are the base and ⚙ shows only the rows it lets the player change (js/profiles.js).
// With neither, the game is the simple one (profile DEFAULT_PROFILE); ?advanced=1 is the full game, every setting.
const yes = (k) => ["1", "yes", "true"].includes(new URLSearchParams(location.search).get(k) ?? "");
/** The page /admin (data-admin, scripts/build.mjs); ?admin=1 where there is no such page (a local server, web_test/). */
export const ADMIN = "admin" in document.documentElement.dataset || yes("admin");
if (ADMIN)
    await requireLogin();
const ADVANCED = yes("advanced");
export const OWN_KEYS = ["kuedro.settings", "kuedro.color.", "kuedro.controls"]; // the player's own choices
if (ADMIN)
    await importOldAdminChoices("kuedro.color." + LOOK_NAME, OWN_KEYS);
const askedProfile = new URLSearchParams(location.search).get("profile");
export const profile = await findProfile(askedProfile || (ADVANCED && !ADMIN ? null : DEFAULT_PROFILE))
    ?? (ADMIN ? await findProfile(DEFAULT_PROFILE) : null);
export const reduced = !!profile && !ADMIN;
// localStorage can be blocked (private mode, sandboxed frames): then the choice is simply not kept.
// With a profile the player's own choices are kept apart («kuedro.settings@scuola»), so they never mix.
// The admin version has no choices of its own: what changes there goes into the profile (`admin.changed`).
const isOwnKey = (k) => OWN_KEYS.some((o) => k.startsWith(o));
const nsKey = (k) => (reduced && isOwnKey(k) ? ownKey(k, profile.name) : k);
export const store = {
    get: (k) => { if (ADMIN && isOwnKey(k))
        return null; try {
        return localStorage.getItem(nsKey(k));
    }
    catch {
        return null;
    } },
    set: (k, v) => {
        if (ADMIN && isOwnKey(k)) {
            state.admin?.changed();
            return;
        }
        try {
            localStorage.setItem(nsKey(k), v);
        }
        catch { /* not kept */ }
    },
};
// Settings (⚙): kept in localStorage as one JSON; a URL parameter of the same name wins for this visit
// (?shadows=0, ?hints=0..4, ?sens=1.5, ...). Colour and controls keep their own keys (see below).
const HINT_LOCAL_MAX = 14, HINT_MAX = 20;
export const SETTINGS = { shadows: true, help: true, zones: true, arrows: true, outToTray: true, skipTurns: true, oneAxis: false, clickOut: true, zonesOne: true, selFrame: true, showOverlap: true, freeOnDrop: true, reactions: true, cat: true, catAfter: 120, catMode: "uno", catStays: true, catPermanent: false, sticks: false, stickMove: "left", stickSize: "medium", sens: 1, viewSpeed: 1, hints: 2, hintLocal: 5, hintMax: 0, solCount: true, solLocal: false, searchDone: false, jollyOnly: true, jollyBtn: true, difficulty: "zones", sources: "goals,goalsNT", tagsOff: "", tagsOut: "", tagTabs: false, gapStart: 3, gapMove: 3, gapFixed: 3, bevel: Math.round(LOOK.bevel * 100), bevelFixed: Math.round(LOOK.bevel * 100), bevelRound: false,
    zoomBtns: "auto", progress: false, emptyCells: "ghost", bg: "", light: LIGHT.normal, lightColor: WHITE, logoColor: LOGO_GOLD, facePrint: true, print: "", keys: "" };
/** Settings read and written by name (the loops over the rows of ⚙): the same object. */
export const byName = (s) => s;
// the choices of the settings made of a few words
export const CHOICES = { zoomBtns: ["auto", "show", "hide"], emptyCells: ["outline", "ghost", "cubes"], difficulty: [...METHODS, "off"], ...Object.fromEntries(PLUGINS.flatMap((p) => p.rows).flatMap((r) => (r.kind === "choice" ? [[r.key, r.choices.map((c) => c.id)]] : []))) };
// the base: the defaults, then the profile's (only known keys of the right type)
export const BASE_SETTINGS = { ...SETTINGS };
for (const [k, v] of Object.entries(profile?.settings || {}))
    if (k in SETTINGS && typeof v === typeof byName(SETTINGS)[k] && (!CHOICES[k] || CHOICES[k].includes(v)))
        byName(BASE_SETTINGS)[k] = v;
export const settings = { ...BASE_SETTINGS };
try {
    Object.assign(settings, JSON.parse(store.get("kuedro.settings") || "{}"));
}
catch { /* defaults */ }
for (const [k, d] of Object.entries(SETTINGS)) {
    const q = new URLSearchParams(location.search).get(k);
    if (q === null || k === "print")
        continue; // ?print= is of the figure of the address alone (printCode)
    byName(settings)[k] = typeof d === "boolean" ? !["0", "false", "no"].includes(q) : typeof d === "number" ? Number(q) || d : q;
}
// the groove between pieces, in % of a cell, one for each kind of piece: laid by the challenge, the one
// being moved, the ones put down (0 allowed: ?gapMove=0). The old on/off «gap» setting maps to all three.
{
    let old = null;
    try {
        old = JSON.parse(store.get("kuedro.settings") || "{}").gap;
    }
    catch { /* none */ }
    for (const k of ["gapStart", "gapMove", "gapFixed"]) {
        const q = new URLSearchParams(location.search).get(k);
        let v = q !== null ? Number(q) : old === false && settings[k] === SETTINGS[k] ? 0 : Number(settings[k]);
        settings[k] = Number.isFinite(v) ? Math.min(20, Math.max(0, Math.round(v))) : SETTINGS[k];
    }
    // «Aiuto» searches on the device with fewer pieces missing than this (0 never, more than the pieces always)
    {
        const q = new URLSearchParams(location.search).get("hintLocal"), v = Number(q !== null ? q : settings.hintLocal);
        settings.hintLocal = Number.isFinite(v) ? Math.min(HINT_LOCAL_MAX, Math.max(0, Math.round(v))) : SETTINGS.hintLocal;
    }
    // the rounded edges, in % of half a cell (0 = sharp, ?bevel=0 allowed)
    for (const k of ["bevel", "bevelFixed"]) {
        const q = new URLSearchParams(location.search).get(k);
        const v = Number(q !== null ? q : settings[k]);
        settings[k] = Number.isFinite(v) ? Math.min(40, Math.max(0, Math.round(v))) : SETTINGS[k];
    }
}
// the levels of «Aiuto» (data-level of the buttons in ⚙)
export const HINT = { none: 0, piece: 1, place: 2, put: 3, mixed: 4 };
/** Every setting within its limits, wherever it comes from (browser, profile, address, options of the figure). */
export function tidySettings() {
    const within = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(v) || 0));
    for (const k of ["sens", "viewSpeed"])
        settings[k] = Math.min(2, Math.max(0.5, Number(settings[k]) || 1));
    for (const k of ["gapStart", "gapMove", "gapFixed"])
        settings[k] = within(settings[k], 0, 20);
    for (const k of ["bevel", "bevelFixed"])
        settings[k] = within(settings[k], 0, 40);
    for (const r of PLUGINS.flatMap((p) => p.rows))
        if (r.kind === "range")
            byName(settings)[r.key] = within(Number(byName(settings)[r.key]), r.min, r.max);
    settings.hintMax = within(Number(settings.hintMax), 0, HINT_MAX); // the hints of a game, 0: no limit
    settings.light = lightLevel(settings.light);
    settings.lightColor = lightColor(settings.lightColor);
    settings.logoColor = logoColor(settings.logoColor);
    settings.keys = writeKeys(readKeys(String(settings.keys)));
    settings.hints = Math.min(HINT.mixed, Math.max(HINT.none, Math.round(Number(settings.hints)))) || (settings.hints === 0 ? HINT.none : HINT.place);
    for (const [k, list] of Object.entries(CHOICES))
        if (list && !list.includes(byName(settings)[k]))
            byName(settings)[k] = byName(BASE_SETTINGS)[k];
}
tidySettings();
/** The options fixed for the figure being played (section «the figure's own options»): over the settings, never saved with them. */
export const fixed = new FixedOptions((k) => (k === "color" ? (state.mono ? colorHex(state.mono) : "multi") : k === "controls" ? state.controlsMode : Object.hasOwn(SETTINGS, k) ? byName(settings)[k] : undefined), (k, v) => {
    if (k === "color")
        state.mono = v === "multi" ? null : parseColor(String(v)) ?? state.mono;
    else if (k === "controls")
        state.controlsMode = CONTROLS.includes(String(v)) ? String(v) : state.controlsMode;
    else
        byName(settings)[k] = v;
});
/** A setting for all the figures, whatever is fixed for this one. */
export const generalSetting = (k) => fixed.general(k);
export const saveSettings = () => {
    const out = {};
    for (const k of Object.keys(SETTINGS))
        if (generalSetting(k) !== byName(BASE_SETTINGS)[k])
            out[k] = generalSetting(k);
    store.set("kuedro.settings", JSON.stringify(out));
};
// controls: "bottoni" (pads), "gesti" (mouse: drag to move, right-drag to rotate) or "sketchup" (as "gesti", but the
// piece in hand follows the mouse along one axis and a click passes to the next one: axis-moves.ts).
// ?controls=gesti|bottoni|sketchup; the last choice is kept; the default is gesti (on a phone too).
export const CONTROLS = ["bottoni", "gesti", "sketchup"];
