// What the page /db (db-page.ts) asks the server, without the page: which tables and columns the database has, the rows of
// a table a few at a time, and how the server is. Only SELECTs, sent with POST /query (db.ts), so all but the version of
// the program works with a server not updated too. The builders of the SQL and the readers of the answers are tested on a
// real SQLite in tests/db-tables.test.mjs.
import { conditions, quoted, type Filters } from "./column-filters.js";
import { DB_URL, dbQuery, firstNumber, type DbRow } from "./db.js";

export interface Column { name: string; type: string; notNull: boolean; key: boolean; preset: string | null }
/** byRowid: its rows have a rowid, so a page far down is reached without walking all the rows before it. */
export interface Table { name: string; view: boolean; byRowid: boolean; columns: Column[] }
/** A value: null, or its first TEXT_MAX characters (a blob: hexadecimal digits) and how long the whole is. */
export interface Cell { type: "null" | "integer" | "real" | "text" | "blob"; text: string; length: number }
export interface Row { rowid: number | null; cells: Cell[] }
/** Which rows: the first or last ones, the ones after or before a rowid, or from an index (0-based). */
export type Place = { at: "first" | "last" } | { at: "after" | "before"; rowid: number } | { at: "index"; index: number };

export const TEXT_MAX = 2000;

/** One row for each column of each table (the tables SQLite keeps for itself are left out). */
export const TABLES_SQL =
  "SELECT m.name AS tab, m.type AS kind, m.type = 'table' AND m.sql NOT LIKE '%WITHOUT ROWID%' AND m.sql NOT LIKE 'CREATE VIRTUAL%' AS byrowid, " +
  'p.name AS col, p.type AS coltype, p."notnull" AS needed, p.pk AS pk, p.dflt_value AS preset ' +
  "FROM sqlite_master m JOIN pragma_table_info(m.name) p " +
  "WHERE m.type IN ('table', 'view') AND m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY m.name COLLATE NOCASE, m.name, p.cid";

/** The answer to TABLES_SQL (the server sends every value as text, and leaves out the nulls). */
export function readTables(rows: DbRow[]): Table[] {
  const tables = new Map<string, Table>();
  for (const r of rows) {
    const name = String(r.tab);
    let table = tables.get(name);
    if (!table) tables.set(name, (table = { name, view: r.kind === "view", byRowid: Number(r.byrowid) === 1, columns: [] }));
    table.columns.push({ name: String(r.col), type: String(r.coltype ?? ""), notNull: Number(r.needed) === 1, key: Number(r.pk) > 0, preset: r.preset == null ? null : String(r.preset) });
  }
  return [...tables.values()];
}

const whereSql = (all: string[]): string => (all.length ? " WHERE " + all.map((c) => `(${c})`).join(" AND ") : "");

export const countSql = (table: Table, filters: Filters = {}): string => `SELECT COUNT(*) AS n FROM ${quoted(table.name)}${whereSql(conditions(table.columns, filters))}`;

/**
 * Some rows of a table, among the ones the filters let through. Each value comes as its type, its length and its bytes in hexadecimal: the server's answer has no
 * nulls and only plain letters, this way they come through too. "last" and "before" give the rows from the last one up.
 */
export function rowsSql(table: Table, place: Place, size: number, filters: Filters = {}): string {
  if (!table.byRowid && place.at !== "first" && place.at !== "index") throw new Error("no rowid");
  const values = table.columns.map(({ name }, i) => {
    const c = quoted(name);
    return `typeof(${c}) AS t${i}, length(${c}) AS l${i}, hex(CAST(substr(${c}, 1, ${TEXT_MAX}) AS BLOB)) AS v${i}`;
  });
  if (table.byRowid) values.unshift("_rowid_ AS id");
  const where = conditions(table.columns, filters);
  if (place.at === "after") where.push(`_rowid_ > ${place.rowid}`);
  if (place.at === "before") where.push(`_rowid_ < ${place.rowid}`);
  const order = table.byRowid ? ` ORDER BY _rowid_${backwards(place) ? " DESC" : ""}` : "";
  return `SELECT ${values.join(", ")} FROM ${quoted(table.name)}${whereSql(where)}${order} LIMIT ${size}` + (place.at === "index" ? ` OFFSET ${place.index}` : "");
}
const backwards = (place: Place): boolean => place.at === "last" || place.at === "before";

/** The answer to rowsSql, always in the table's order. */
export function readRows(table: Table, place: Place, rows: DbRow[]): Row[] {
  const list = rows.map((r) => ({
    rowid: r.id == null ? null : Number(r.id),
    cells: table.columns.map((_, i): Cell => {
      const type = String(r["t" + i]) as Cell["type"], hex = String(r["v" + i] ?? "");
      return { type, text: type === "blob" ? hex : textOf(hex), length: Number(r["l" + i] ?? 0) };
    }),
  }));
  return backwards(place) ? list.reverse() : list;
}
const textOf = (hex: string): string => new TextDecoder().decode(Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16)));

// ---- the questions

// counting or skipping hundreds of thousands of rows takes the NAS a while
const LONG = { timeout: 120000 };

export const loadTables = async (): Promise<Table[]> => readTables(await dbQuery(TABLES_SQL));
export const countRows = async (table: Table, filters?: Filters): Promise<number> => firstNumber(await dbQuery(countSql(table, filters), LONG));
export const loadRows = async (table: Table, place: Place, size: number, filters?: Filters): Promise<Row[]> => readRows(table, place, await dbQuery(rowsSql(table, place, size, filters), LONG));

/** The program running on the server (SQLServer server-info.js); commit and date are null if it does not know them. */
export interface Program { version: string; commit: string | null; date: string | null; started: string; node: string }
/**
 * How the server is. "off": ?db=off; "silent": no answer; "noDatabase": it answers, but not from the database.
 * program: null with a server that has no GET /version yet. ms: how long the database took to answer.
 */
export type ServerState =
  | { state: "off" | "silent" }
  | { state: "noDatabase"; program: Program | null; why: string }
  | { state: "ok"; program: Program | null; sqlite: string; bytes: number; ms: number };

export async function checkServer(): Promise<ServerState> {
  if (DB_URL === "off") return { state: "off" };
  let program: Program | null = null;
  try {
    const r = await fetch(DB_URL + "/version", { signal: AbortSignal.timeout(15000), cache: "no-store" });
    if (r.ok) program = (await r.json()) as Program;
  } catch { return { state: "silent" }; }
  try {
    const t0 = performance.now();
    const [row] = await dbQuery("SELECT sqlite_version() AS v, page_count * page_size AS bytes FROM pragma_page_count(), pragma_page_size()", { timeout: 30000 });
    return { state: "ok", program, sqlite: String(row.v), bytes: Number(row.bytes), ms: Math.round(performance.now() - t0) };
  } catch (e) { return { state: "noDatabase", program, why: e instanceof Error ? e.message : String(e) }; }
}
