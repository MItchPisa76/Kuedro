// Profiles: base settings for the game, made in the admin version (?admin=1) and used with ?profile=.
// A profile is { name, settings: {key: value}, color, controls, panel: [row keys of ⚙ the player may change] }.
// Where they live:
// - data/profiles.json: shared by everyone ({ "name": profile, ... }); the admin downloads it and puts it there;
// - this browser (localStorage "kuedro.profiles"): the admin's own, saved with «Salva profilo»;
// - the address itself: ?profile=~<base64url of the JSON>, a link that works anywhere without either.

/** A value of a setting kept in a profile. */
export type SettingValue = boolean | number | string;
/** A base for the game: its settings, colour, controls and the rows of ⚙ the player may change. */
export interface Profile {
  name: string;
  settings: Record<string, SettingValue>;
  color?: string;
  controls?: string;
  panel: string[];
}
type ProfileMap = Record<string, Profile>;

const LOCAL = "kuedro.profiles";
export const SHARED_URL = "data/profiles.json";
/** The profile of the game opened with no ?profile=, ?advanced=1 or ?admin=1: the simple game. */
export const DEFAULT_PROFILE = "semplice";
/** The rows of ⚙ a player keeps when a profile names none. */
export const DEFAULT_PANEL = ["color", "bg", "controls", "help", "hints"];

const read = (): ProfileMap => { try { return JSON.parse(localStorage.getItem(LOCAL) || "{}") || {}; } catch { return {}; } };
const write = (all: ProfileMap) => { try { localStorage.setItem(LOCAL, JSON.stringify(all)); return true; } catch { return false; } };

/** The profiles saved in this browser. */
export const localProfiles = () => read();
/** Saves (or replaces) a profile in this browser; false if the browser keeps nothing. */
export function saveLocalProfile(p: Profile) { const all = read(); all[p.name] = p; return write(all); }
/** Deletes a profile saved in this browser. */
export function deleteLocalProfile(name: string) { const all = read(); delete all[name]; return write(all); }

/** The shared profiles (data/profiles.json), {} if the file is missing or broken. */
export async function sharedProfiles(url = SHARED_URL): Promise<ProfileMap> {
  try {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) return {};
    const j = await r.json();
    return j && typeof j === "object" && !Array.isArray(j) ? j : {};
  } catch { return {}; }
}

/** A profile carried in the address: "~" + base64url(JSON). */
export function encodeProfile(p: Profile): string {
  const bytes = new TextEncoder().encode(JSON.stringify(p));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return "~" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeProfile(s: string): Profile | null {
  try {
    const b = s.slice(1).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b + "===".slice((b.length + 3) % 4));
    return clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))));
  } catch { return null; }
}

/** Keeps only the known parts of a profile (it may come from an address anyone can write). */
export function clean(p: any, name: string = p?.name): Profile | null {
  if (!p || typeof p !== "object") return null;
  const settings = p.settings && typeof p.settings === "object" ? p.settings : {};
  return {
    name: String(name || "profilo").slice(0, 40),
    settings: Object.fromEntries(Object.entries(settings).filter(([, v]) => ["boolean", "number", "string"].includes(typeof v))) as Record<string, SettingValue>,
    ...(typeof p.color === "string" ? { color: p.color } : {}),
    ...(typeof p.controls === "string" ? { controls: p.controls } : {}),
    panel: Array.isArray(p.panel) ? p.panel.filter((k: unknown) => typeof k === "string") : DEFAULT_PANEL,
  };
}

/** The profile asked with ?profile= (inline, this browser's, then the shared file), or null. */
export async function findProfile(asked: string | null): Promise<Profile | null> {
  if (!asked) return null;
  if (asked.startsWith("~")) return decodeProfile(asked);
  const mine = read()[asked];
  if (mine) return clean(mine, asked);
  const shared = (await sharedProfiles())[asked];
  return shared ? clean(shared, asked) : null;
}
