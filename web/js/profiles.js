// Profiles: base settings for the game, made in the admin version (?admin=1) and used with ?profile=.
// A profile is { name, settings: {key: value}, color, controls, panel: [row keys of ⚙ the player may change] }.
// Where they live:
// - this browser (localStorage "kuedro.profiles"): the admin's own, saved at every change; they win over the shared ones;
// - the server's table watermarksNT (profiles-db.ts): shared by everyone, written by the admin («Pubblica per tutti»);
// - data/profiles.json: shared by everyone ({ "name": profile, ... }), for the profiles the table does not have;
// - the address itself: ?profile=~<base64url of the JSON>, a link that works anywhere without either.
import { tableProfiles } from "./profiles-db.js?v=241ef8c476";
const LOCAL = "kuedro.profiles";
export const SHARED_URL = "data/profiles.json";
/** The profile of the game opened with no ?profile= or ?advanced=1 (the simple game), and the one ?admin=1 edits. */
export const DEFAULT_PROFILE = "semplice";
/** The rows of ⚙ a player keeps when a profile names none. */
export const DEFAULT_PANEL = ["color", "bg", "controls", "help", "hints"];
const read = () => { try {
    return JSON.parse(localStorage.getItem(LOCAL) || "{}") || {};
}
catch {
    return {};
} };
const write = (all) => { try {
    localStorage.setItem(LOCAL, JSON.stringify(all));
    return true;
}
catch {
    return false;
} };
/** The profiles saved in this browser. */
export const localProfiles = () => read();
/** Saves (or replaces) a profile in this browser; false if the browser keeps nothing. */
export function saveLocalProfile(p) { const all = read(); all[p.name] = p; return write(all); }
/** Deletes a profile saved in this browser. */
export function deleteLocalProfile(name) { const all = read(); delete all[name]; return write(all); }
/** The key of a choice the player makes with a profile, apart from those of the full game. */
export const ownKey = (key, profile) => key + "@" + profile;
/** Forgets what was chosen in this browser while playing with a profile (`keys`: how those keys start). */
export function clearOwnChoices(profile, keys) {
    try {
        for (const k of Object.keys(localStorage))
            if (k.endsWith(ownKey("", profile)) && keys.some((o) => k.startsWith(o)))
                localStorage.removeItem(k);
    }
    catch { /* nothing kept */ }
}
/** The profiles of data/profiles.json, {} if the file is missing or broken. */
export async function fileProfiles(url = SHARED_URL) {
    try {
        const r = await fetch(url, { cache: "no-cache" });
        if (!r.ok)
            return {};
        const j = await r.json();
        return j && typeof j === "object" && !Array.isArray(j) ? j : {};
    }
    catch {
        return {};
    }
}
/** A profile carried in the address: "~" + base64url(JSON). */
export function encodeProfile(p) {
    const bytes = new TextEncoder().encode(JSON.stringify(p));
    let bin = "";
    for (const b of bytes)
        bin += String.fromCharCode(b);
    return "~" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeProfile(s) {
    try {
        const b = s.slice(1).replace(/-/g, "+").replace(/_/g, "/");
        const bin = atob(b + "===".slice((b.length + 3) % 4));
        return clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))));
    }
    catch {
        return null;
    }
}
/** Keeps only the known parts of a profile (it may come from an address anyone can write). */
export function clean(p, name = p?.name) {
    if (!p || typeof p !== "object")
        return null;
    const settings = p.settings && typeof p.settings === "object" ? p.settings : {};
    return {
        name: String(name || "profilo").slice(0, 40),
        settings: Object.fromEntries(Object.entries(settings).filter(([, v]) => ["boolean", "number", "string"].includes(typeof v))),
        ...(typeof p.color === "string" ? { color: p.color } : {}),
        ...(typeof p.controls === "string" ? { controls: p.controls } : {}),
        panel: Array.isArray(p.panel) ? p.panel.filter((k) => typeof k === "string") : DEFAULT_PANEL,
    };
}
/** The profile asked with ?profile= (inline, this browser's, the server's table, then the file), or null. */
export async function findProfile(asked) {
    if (!asked)
        return null;
    if (asked.startsWith("~"))
        return decodeProfile(asked);
    for (const from of [read, tableProfiles, fileProfiles]) {
        const all = await from();
        const p = Object.hasOwn(all, asked) ? clean(all[asked], asked) : null;
        if (p)
            return p;
    }
    return null;
}
/**
 * The admin version used to keep its changes with those of the full game, where the simple game never saw them:
 * the first time they enter the simple game's profile in this browser («Ripristina» in the admin takes them out).
 */
export async function importOldAdminChoices(colorKey, ownKeys) {
    const DONE = "kuedro.admin.imported";
    try {
        if (localStorage.getItem(DONE))
            return;
        const settings = JSON.parse(localStorage.getItem("kuedro.settings") || "{}") || {};
        const color = localStorage.getItem(colorKey), controls = localStorage.getItem("kuedro.controls");
        if (Object.keys(settings).length || color || controls) {
            const p = await findProfile(DEFAULT_PROFILE);
            if (!p)
                return; // the shared file did not answer: next time
            const merged = clean({ ...p, settings: { ...p.settings, ...settings }, ...(color ? { color } : {}), ...(controls ? { controls } : {}) });
            if (merged && saveLocalProfile(merged))
                clearOwnChoices(DEFAULT_PROFILE, ownKeys);
        }
        localStorage.setItem(DONE, "1");
    }
    catch { /* nothing kept */ }
}
