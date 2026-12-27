// Who is in, with Google or Facebook, as the game's server knows it (SQLServer auth.js, access.js): GET /auth, POST /auth/google
// and /auth/facebook. The server gives a token, kept in this browser and sent with everything that writes (jsonHeaders). It is the
// server that protects the data: the closed pages (gate.ts) are only the door. No page here; nothing ever throws. Tested in tests/auth.test.mjs.
import { DB_URL } from "./db.js";

/** What is wrong in the server's data/auth.json (SQLServer auth.js whyNotJson, whatIsMissing). */
export interface Problem { why: string; line?: number; field?: string; code?: string }
export type Provider = "google" | "facebook";
export interface Person { email: string; name: string; via: Provider }
/**
 * open: nobody has to log in (configured: false, the server has no login set up; or ?db=off); in: person is in, null when the server
 * is silent and this browser was in; out: one has to log in, with these public codes for the buttons; silent: no answer, and nothing known.
 */
export type Access =
  | { state: "open"; configured: boolean }
  | { state: "in"; person: Person | null }
  | { state: "out"; google: string | null; facebook: string | null; problem?: Problem }
  | { state: "silent" };

// kept for each server: a page opened with ?db=another never sends it the token of this one
const TOKEN = "kuedro.auth@" + DB_URL, WAS_OPEN = "kuedro.auth.open@" + DB_URL;
const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* not kept */ } };
/** The token of this visit too: a browser that keeps nothing still lets one in until the page is left. */
let token = read(TOKEN);
const setToken = (t: string | null) => { token = t; write(TOKEN, t); };

const authHeaders = (): Record<string, string> => (token ? { Authorization: "Bearer " + token } : {});
/** The headers of a request that writes: JSON, from who is in. */
export const jsonHeaders = (): Record<string, string> => ({ "Content-Type": "application/json", ...authHeaders() });

/** How things are now. A server not updated (404) has no login: open. */
export async function checkAccess(): Promise<Access> {
  if (DB_URL === "off") return { state: "open", configured: true };
  try {
    const r = await fetch(DB_URL + "/auth", { headers: authHeaders(), cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (!r.ok && r.status !== 404) throw new Error("HTTP " + r.status);
    const a = r.ok ? ((await r.json()) as { required: boolean; google: string | null; facebook: string | null; person: Person | null; token?: string; problem?: Problem }) : null;
    write(WAS_OPEN, a?.required ? null : "1");
    if (!a?.required) return { state: "open", configured: false };
    if (!a.person) { setToken(null); return { state: "out", google: a.google, facebook: a.facebook, ...(a.problem ? { problem: a.problem } : {}) }; }
    if (a.token) setToken(a.token); // a newer one: who comes back often never has to log in again
    return { state: "in", person: a.person };
  } catch {
    // the server is off: who was in, or found it open, goes on with what this browser has
    if (token) return { state: "in", person: null };
    return read(WAS_OPEN) ? { state: "open", configured: false } : { state: "silent" };
  }
}

/** Why one is not in: notAllowed (email: "" when the account does not tell it), invalid, silent. */
export type EnterAnswer = { ok: true; person: Person } | { ok: false; why: "notAllowed"; email: string } | { ok: false; why: "invalid" | "silent" };
/** Gives the server what the button of Google (credential) or Facebook (access token) gave. */
export async function enter(via: Provider, given: string): Promise<EnterAnswer> {
  try {
    const r = await fetch(`${DB_URL}/auth/${via}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(via === "google" ? { credential: given } : { accessToken: given }), signal: AbortSignal.timeout(20000),
    });
    const a = (await r.json()) as { token?: string; person?: Person; email?: string };
    if (r.ok && a.token && a.person) { setToken(a.token); return { ok: true, person: a.person }; }
    if (r.status === 403) return { ok: false, why: "notAllowed", email: a.email ?? "" };
    return { ok: false, why: r.status === 401 ? "invalid" : "silent" };
  } catch { return { ok: false, why: "silent" }; }
}

/** Out, in this browser. */
export const leave = () => setToken(null);
