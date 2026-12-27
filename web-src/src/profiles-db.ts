// The profiles on the game's server, for everyone: the table watermarksNT (GET, PUT and DELETE /profiles, SQLServer
// watermarks-nt.js). Who may write is decided there alone (access.js). The last answer is kept in this browser, for when
// the server is slow or off. Nothing here ever throws. Tested in tests/profiles.test.mjs.
import { jsonHeaders } from "./auth.js";
import { DB_URL } from "./db.js";
import type { ProfileMap, Profile } from "./profiles.js";

const URL_PROFILES = DB_URL + "/profiles", CACHE = "kuedro.profiles.db";
/** The game does not start before it has its profile: past this (ms) the last known ones do. */
const PATIENCE = 2500;

const isMap = (o: unknown): o is ProfileMap => !!o && typeof o === "object" && !Array.isArray(o);
const cached = (): ProfileMap => { try { const o: unknown = JSON.parse(localStorage.getItem(CACHE) || "{}"); return isMap(o) ? o : {}; } catch { return {}; } };
const keep = (all: ProfileMap) => { try { localStorage.setItem(CACHE, JSON.stringify(all)); } catch { /* not kept */ } };

/** Why the server did not take a change: "old" it has no /profiles yet, "refused" it may not be written by who asks, "invalid" not a good profile, "silent" no answer. */
export type Refusal = "old" | "refused" | "invalid" | "silent";
const REFUSALS: Record<number, Refusal> = { 404: "old", 401: "refused", 403: "refused", 400: "invalid" };

/** All the profiles of the table (after the change, if one is asked), or why not. */
async function ask(query = "", init: RequestInit = {}): Promise<ProfileMap | Refusal> {
  if (DB_URL === "off") return "silent";
  try {
    const r = await fetch(URL_PROFILES + query, { cache: "no-store", signal: AbortSignal.timeout(15000), ...init });
    if (!r.ok) return REFUSALS[r.status] ?? "silent";
    const all: unknown = await r.json();
    if (!isMap(all)) return "silent";
    keep(all);
    return all;
  } catch { return "silent"; }
}

let asked: Promise<ProfileMap | Refusal> | null = null;
/** The profiles of the table, asked once for each opening of the page; the last known ones if the server does not answer in time. */
export async function tableProfiles(): Promise<ProfileMap> {
  if (DB_URL === "off") return {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Refusal>((ok) => { timer = setTimeout(() => ok("silent"), PATIENCE); });
  const all = await Promise.race([(asked ??= ask()), late]); // a late answer is kept for the next time
  clearTimeout(timer);
  return typeof all === "string" ? cached() : all;
}
/** Saves a profile for everyone, in the place of the one with its name. */
export const sendProfile = (profile: Profile) =>
  ask("", { method: "PUT", headers: jsonHeaders(), body: JSON.stringify({ profile }) });
/** Takes a profile off the table, for everyone. */
export const removeProfile = (name: string) => ask("?" + new URLSearchParams({ name }), { method: "DELETE", headers: jsonHeaders() });
