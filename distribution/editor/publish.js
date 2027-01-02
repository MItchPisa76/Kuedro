// Publishing from the editor, through the game's server (SQLServer publish.js). The keys of GitHub stay on that server: here
// there is only the login one is in with. A target with id "github" takes the files of the site; the others (itch) make and
// upload the package by themselves, and are the platform with the same id. Nothing here ever throws.
import { DB_URL } from "../../web/js/db.js";
import { jsonHeaders } from "../../web/js/auth.js";

const WHY = {
  login: "per pubblicare da qui bisogna entrare con il login",
  old: "il server del gioco è da aggiornare",
  silent: "il server non risponde",
  token: "GitHub non accetta il token sul server: è scaduto o sbagliato",
  noToken: "sul server manca il token di GitHub, in data/publish.json",
  file: "sul server data/publish.json non si legge: c'è un errore nel JSON",
  permission: "il token sul server non ha il permesso o il repository giusto",
  changed: "intanto i file su GitHub sono cambiati",
};
async function ask(path, body) {
  if (DB_URL === "off") return { why: "silent" };
  try {
    const r = await fetch(DB_URL + "/publish" + path, { method: body ? "POST" : "GET", headers: jsonHeaders(), cache: "no-store", body: body && JSON.stringify(body), signal: AbortSignal.timeout(body ? 60000 : 8000) });
    if (r.status === 401) return { why: "login" };
    if (r.status === 404) return { why: "old" };
    const answer = await r.json();
    return r.ok ? answer : { why: answer.why ?? "silent" };
  } catch { return { why: "silent" }; }
}
const said = (a) => (a.why ? { wrong: WHY[a.why] ?? WHY.silent } : a);

/** { ids, files, wrong }: where one can publish, and the files of the site as they are now on GitHub (null: wrong says why). */
export async function readTargets() {
  const answer = await ask("");
  if (answer.why) return { ids: [], files: null, ...said(answer) };
  const ids = answer.targets.map((t) => t.id);
  if (!ids.includes("github")) return { ids, files: null, wrong: answer.problem === "file" ? WHY.file : WHY.noToken };
  const now = said(await ask("/github"));
  return { ids, files: now.files ?? null, wrong: now.wrong };
}
/** files: { name: { text, version } } -> { url, versions } or { wrong }. */
export const publishFiles = async (files) => said(await ask("/github", { files }));
/** Has a platform make its package: with the extensions, or the base game alone -> { url } or { wrong }. */
export const publishPlatform = async (id, extensions) => said(await ask("/" + id, { extensions }));
