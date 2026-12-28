// The Unity game's database (the same server and API as the game): POST /query with the SQL in
// base64, the answer the rows as JSON in base64. ?db= gives another server, ?db=off none.
// Shared by the game (app.js) and the solution viewer (viewer.js).
/** One row of an answer: column name to value (the server sends numbers as text too). */
export type DbRow = Record<string, unknown>;

const params = new URLSearchParams(location.search);
// The key the server asks on /query (SQLServer indexSQLLite.js KEY, the game's SQLite_TOKEN), in
// base64 like the Unity game. Public in this page by the owner's choice; ?dbkey= gives another one.
export const DB_KEY = params.get("dbkey") || "7G8FKIKam_yN4uU-xdbXc4zoDt9bCjRmaC35QuMAiWLPhd--aSaSTQ";
export const DB_URL = params.get("db") || "https://kuedro.myqnapcloud.com:3004";
// A solution far down the table (LIMIT 261731,1 on the cube) makes SQLite walk all the rows before it:
// on the NAS that takes more than a few seconds, so the wait is long.
// While somebody writes (a search of /build sends its solutions) the server refuses to read, «SQLITE_BUSY»: asked again
// after a while, a few times.
const BUSY_TRIES = 8, BUSY_WAIT = 700;
export async function dbQuery(sql: string, { timeout = 60000 } = {}): Promise<DbRow[]> {
  if (DB_URL === "off") throw new Error("no database");
  for (let left = BUSY_TRIES; ; left--) {
    try { return await ask(sql, timeout); } catch (err) {
      if (!(err instanceof BusyError) || left <= 1) throw err;
      await new Promise((ok) => setTimeout(ok, BUSY_WAIT));
    }
  }
}
class BusyError extends Error {}
async function ask(sql: string, timeout: number): Promise<DbRow[]> {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(DB_URL + "/query?", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: btoa(sql), key: btoa(DB_KEY) }), signal: ctl.signal });
    if (!r.ok) {
      if (/SQLITE_(BUSY|LOCKED)/.test(await r.text().catch(() => ""))) throw new BusyError("è occupato a scrivere");
      throw new Error("HTTP " + r.status);
    }
    let t = (await r.text()).trim();
    if (t.startsWith('"')) t = t.slice(1, -1);
    try { return JSON.parse(atob(t)); } catch { return JSON.parse(t); }
  } finally { clearTimeout(timer); }
}
/**
 * A text column read with hex(): /query cuts every letter to one byte, so an emoji in a text breaks the whole answer and,
 * in a question, an accent finds nothing. Texts written by people go through here, and rows are asked by id.
 */
export const textOfHex = (hex: unknown): string =>
  new TextDecoder().decode(Uint8Array.from(String(hex ?? "").match(/../g) ?? [], (b) => parseInt(b, 16)));
/** A text in a question, as hexadecimal digits. */
export const sqlText = (text: string): string =>
  `CAST(X'${[...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, "0")).join("")}' AS TEXT)`;
/** The number in the first row of an answer (COUNT(*) AS n, or the server's own column name). */
export const firstNumber = (rows: unknown): number => {
  const r = Array.isArray(rows) && rows[0];
  const n = r ? parseInt(String(r.n ?? Object.values(r)[0]).replace(/"/g, ""), 10) : NaN;
  return n >= 0 ? n : NaN;
};
