// The filters over the columns of the page /db: what is written in one becomes a condition in SQL. No page here: tested
// on a real SQLite in tests/db-tables.test.mjs. What one can write:
//   text           the value contains it (capitals do not count)
//   =text !=text   exactly that, or not that ("=" alone: the empty text)
//   >5 >=5 <5 <=5  compared
//   NULL !NULL     no value, some value
// and in the columns of a solution (hash_X...: five cells of two digits, "0102030405"; a piece of 4 cubes ends with "00"):
//   12  or  5 12   the piece is on all these cells
import type { Column } from "./db-tables.js";

/** What is written over each column, by its name; the empty ones are not there. */
export type Filters = Record<string, string>;

/** A name of the database, quoted for SQL. */
export const quoted = (name: string): string => '"' + name.replace(/"/g, '""') + '"';
/** A text for SQL, as its bytes: the server reads the questions as plain ASCII, and nothing written can get out of it. */
const literal = (text: string): string =>
  `CAST(x'${[...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, "0")).join("")}' AS TEXT)`;

const CELLS_IN_HASH = 5;
export const isHash = (column: Column): boolean => /^hash_\w$/i.test(column.name);
/** The cells written in a filter ("5, 12"), or null if it is something else. */
const cellsIn = (text: string): string[] | null =>
  (/^\d{1,2}([\s,;]+\d{1,2})*$/.test(text) ? text.split(/[\s,;]+/).map((n) => n.padStart(2, "0")) : null);

/** The condition of one filter. */
function condition(column: Column, written: string): string {
  const c = quoted(column.name), text = written.trim();
  if (/^null$/i.test(text)) return `${c} IS NULL`;
  if (/^!\s*null$/i.test(text)) return `${c} IS NOT NULL`;
  const compared = /^(!=|>=|<=|=|>|<)\s*(.*)$/s.exec(text);
  if (compared) return compared[1] === "!=" ? `(${c} IS NULL OR ${c} != ${literal(compared[2])})` : `${c} ${compared[1]} ${literal(compared[2])}`;
  if (isHash(column)) {
    const cells = cellsIn(text);
    const places = Array.from({ length: CELLS_IN_HASH }, (_, i) => `substr(${c}, ${2 * i + 1}, 2)`).join(", ");
    if (cells) return cells.map((n) => `'${n}' IN (${places})`).join(" AND ");
    if (text.length === 2 * CELLS_IN_HASH && /^\d+$/.test(text)) return `${c} = '${text}'`; // a whole hash: quick with an index
  }
  return `${c} LIKE ${literal("%" + text.replace(/[\\%_]/g, "\\$&") + "%")} ESCAPE '\\'`;
}

/** The conditions of all the filters on the columns there are. */
export const conditions = (columns: Column[], filters: Filters): string[] =>
  columns.filter((c) => filters[c.name]?.trim()).map((c) => condition(c, filters[c.name]));
