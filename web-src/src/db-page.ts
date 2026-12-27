// db.html (published at /db): the game's database, to look at: how the server is, the tables with their columns, and the
// rows of a table a page at a time. What it asks the server is in db-tables.ts; nothing here changes the database.
// Address: ?table=NAME&row=1&size=50 (row: the first one shown, from 1) and ?filter.COLUMN=text (column-filters.ts), plus ?db= and ?dbkey= as in the game.
import { isHash, type Filters } from "./column-filters.js";
import { DB_URL } from "./db.js";
import { $, find } from "./dom.js";
import { requireLogin } from "./gate.js";
import { TEXT_MAX, checkServer, countRows, loadRows, loadTables, type Cell, type Place, type Program, type Row, type ServerState, type Table } from "./db-tables.js";

await requireLogin();

const CHECK_EVERY = 30000; // ms between two looks at the server, while the page is in sight

const number = (n: number): string => n.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions);
const when = (iso: string): string => new Date(iso).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" });
const megabytes = (bytes: number): string => (bytes / 1e6).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " MB";
const rowsText = (n: number): string => (n === 1 ? "1 riga" : `${number(n)} righe`);

/** A new element with its class and its content (text is never read as HTML: the database is written by anyone). */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...content: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...content);
  return e;
}

// ---- state

const sizeSelect = $<HTMLSelectElement>("size");
let tables: Table[] = [];
const counts = new Map<string, number | null>(); // rows of each table; null: the count did not come
let table: Table | null = null;
let filters: Filters = {}; // of the table shown
let matches: number | null | undefined; // the rows they let through; undefined: not counted yet, null: the count did not come
let rows: Row[] = [];
let from = 0; // index of the first row shown
/** How many rows there are to walk: all of them, or the filtered ones. */
const total = (): number | null | undefined => (Object.keys(filters).length ? matches : counts.get(table!.name));
let asked = 0; // the last request for rows: the answers to older ones are dropped
const wantedSize = new URLSearchParams(location.search).get("size");
if ([...sizeSelect.options].some((o) => o.value === wantedSize)) sizeSelect.value = wantedSize!;
const size = (): number => Number(sizeSelect.value);

// ---- the server

const PROGRAM_OLD = "non la dice ancora: il programma sul server è di prima della pagina /db. Riavvia il Docker per aggiornarlo";
const programText = (p: Program): string => [p.version, p.commit && `commit ${p.commit}`, p.date && `del ${when(p.date)}`].filter(Boolean).join(" · ");

/** The state of the connection: a colour, a line, and what to do when something is wrong. */
function stateText(s: ServerState): { light: string; text: string; help: string } {
  switch (s.state) {
    case "ok": return { light: "good", text: `Connesso · risponde in ${number(s.ms)} ms`, help: "" };
    case "off": return { light: "bad", text: "Spento", help: "La pagina è aperta con ?db=off: non chiede niente al server." };
    case "silent": return { light: "bad", text: "Il server non risponde", help: "Controlla che il NAS e il Docker siano accesi e che la porta sia raggiungibile. La pagina riprova da sola." };
    case "noDatabase": return { light: "half", text: "Il server risponde, il database no", help: `Il programma è acceso ma la domanda al database non è riuscita (${s.why}).` };
  }
}

function showServer(s: ServerState): void {
  const { light, text, help } = stateText(s), answers = s.state === "ok" || s.state === "noDatabase";
  $("light").className = light;
  $("state").textContent = text;
  $("help").textContent = help;
  $("help").hidden = !help;
  $("checked").textContent = new Date().toLocaleTimeString("it-IT");
  $("program").textContent = !answers ? "–" : s.program ? programText(s.program) : PROGRAM_OLD;
  $("started").textContent = answers && s.program ? when(s.program.started) : "–";
  $("sqlite").textContent = s.state === "ok" ? s.sqlite : "–";
  $("bytes").textContent = s.state === "ok" ? megabytes(s.bytes) : "–";
}

let checking = false;
/** Looks at the server; the tables are read the first time it answers. */
async function check(): Promise<void> {
  if (checking) return;
  checking = true;
  $<HTMLButtonElement>("again").disabled = true;
  try {
    const s = await checkServer();
    showServer(s);
    if (s.state === "ok" && !tables.length) await readTables();
  } finally {
    checking = false;
    $<HTMLButtonElement>("again").disabled = false;
  }
}

// ---- the tables

async function readTables(): Promise<void> {
  try {
    tables = await loadTables();
  } catch (e) {
    $("tablesNote").textContent = `Non riesco a leggere le tabelle (${(e as Error).message}).`;
    return;
  }
  $("tablesNote").textContent = tables.length ? "" : "Il database non ha tabelle.";
  const query = new URLSearchParams(location.search); // as it is now: «Aggiorna» stays where the page was
  const first = tables.find((t) => t.name === query.get("table")) ?? tables[0];
  if (first) void openTable(first, Math.max(0, (parseInt(query.get("row") ?? "", 10) || 1) - 1), filtersIn(query, first));
  void countAll(first);
}

/** The rows of all the tables, one count at a time not to load the NAS; the table shown comes first. */
async function countAll(first?: Table): Promise<void> {
  const list = tables;
  for (const t of [...list].sort((a, b) => +(b === first) - +(a === first))) {
    const n = await countRows(t).catch(() => NaN);
    if (tables !== list) return; // «Aggiorna» meanwhile: they are being counted again
    counts.set(t.name, n >= 0 ? n : null);
    showTables();
    if (t === table) showPager();
  }
}

const countOf = (t: Table): string => {
  const n = counts.get(t.name);
  return n === undefined ? "conto…" : n === null ? "righe non contate" : rowsText(n);
};

function showTables(): void {
  $("tables").replaceChildren(...tables.map((t) => {
    const b = el("button", t === table ? "on" : "", el("b", "", t.name), el("small", "", `${countOf(t)} · ${t.columns.length} colonne${t.view ? " · vista" : ""}`));
    b.setAttribute("aria-pressed", String(t === table));
    b.onclick = () => { if (t !== table) void openTable(t); };
    return b;
  }));
}

function showColumns(t: Table): void {
  $("columns").replaceChildren(...t.columns.map((c) => {
    const notes = [c.key && "chiave", c.notNull && "obbligatoria", c.preset !== null && `di base ${c.preset}`].filter((x): x is string => !!x);
    return el("tr", "", el("th", "", c.name), el("td", "", c.type || "–"), el("td", "", notes.join(", ")));
  }));
  $("columnsTitle").textContent = `Colonne (${t.columns.length})`;
}

function openTable(t: Table, index = 0, only: Filters = {}): Promise<void> {
  table = t;
  filters = only;
  rows = [];
  $("content").hidden = false;
  $("name").textContent = t.name;
  showTables();
  showColumns(t);
  showHead(t);
  void countMatches();
  return go(index ? { at: "index", index } : { at: "first" }, index);
}

// ---- the filters

const FILTER = "filter."; // before the name of the column, in the address
const filtersIn = (query: URLSearchParams, t: Table): Filters =>
  Object.fromEntries(t.columns.map((c) => [c.name, query.get(FILTER + c.name)?.trim() ?? ""]).filter(([, text]) => text));

/** The names of the columns, each with its filter under it. It stays while the rows change, so a filter keeps the cursor. */
function showHead(t: Table): void {
  const heads = t.columns.map((c) => {
    const input = el("input", "filter");
    input.type = "search";
    input.name = c.name;
    input.value = filters[c.name] ?? "";
    input.placeholder = isHash(c) ? "caselle" : "filtra";
    input.autocomplete = "off";
    input.setAttribute("aria-label", `Filtra ${c.name}`);
    input.onchange = () => filterBy(c.name, input.value); // Enter, or leaving the box: not at each letter, the NAS reads the whole table
    input.addEventListener("search", () => filterBy(c.name, input.value)); // its ✕
    return el("th", "", c.name, el("small", "", c.type), input);
  });
  $("grid").replaceChildren(el("thead", "", el("tr", "", el("th", "", "#"), ...heads)), el("tbody"));
}

function filterBy(column: string, written: string): void {
  const text = written.trim();
  if (text === (filters[column] ?? "")) return;
  const { [column]: _, ...others } = filters;
  setFilters(text ? { ...others, [column]: text } : others);
}
function setFilters(next: Filters): void {
  filters = next;
  void countMatches();
  void byIndex(0);
}

/** How many rows the filters let through; nothing to ask without filters. */
async function countMatches(): Promise<void> {
  const mine = filters, some = Object.keys(mine).length > 0;
  matches = undefined;
  $("noFilters").hidden = !some;
  if (!some) return;
  const n = await countRows(table!, mine).catch(() => NaN);
  if (filters !== mine) return; // other filters meanwhile
  matches = n >= 0 ? n : null;
  showPager();
}

// ---- the rows

/** Shows the rows at a place; index: where the first of them is in the table ("last" works it out from the count). */
async function go(place: Place, index: number): Promise<void> {
  const t = table!, mine = ++asked;
  $("rowsNote").textContent = Object.keys(filters).length ? "Cerco le righe…" : "Leggo le righe…";
  try {
    const list = await loadRows(t, place, size(), filters);
    if (mine !== asked) return;
    rows = list;
    from = place.at === "last" ? Math.max(0, (total() ?? 0) - list.length) : place.at === "before" ? Math.max(0, from - list.length) : index;
    $("rowsNote").textContent = list.length ? "" : index ? "Da qui in poi non ci sono righe." : Object.keys(filters).length ? "Nessuna riga con questi filtri." : "La tabella è vuota.";
    showRows();
    showPager();
    keepAddress(t);
  } catch (e) {
    if (mine !== asked) return;
    $("rowsNote").textContent = `Non riesco a leggere le righe (${(e as Error).message}).`;
    showPager();
  }
}

function showRows(): void {
  find($("grid"), "tbody").replaceChildren(...rows.map((r, i) => el("tr", "", el("th", "", number(from + i + 1)), ...r.cells.map(cellOf))));
  $("scroller").scrollTop = 0;
}

function cellOf(c: Cell): HTMLTableCellElement {
  if (c.type === "null") return el("td", "null", "NULL");
  const cut = c.length > TEXT_MAX;
  const td = el("td", c.type, el("span", "", c.text + (cut ? `… (${number(c.length)} ${c.type === "blob" ? "byte" : "caratteri"} in tutto)` : "")));
  if (c.text.length > 40) {
    td.classList.add("long");
    td.title = "Tocca per vederlo tutto";
    td.onclick = () => { if (!getSelection()?.toString()) td.classList.toggle("whole"); };
  }
  return td;
}

function showPager(): void {
  const n = total(), end = from + rows.length;
  $("range").textContent = rows.length ? `${number(from + 1)}–${number(end)}${n == null ? "" : ` di ${number(n)}`}` : "";
  if (rows.length && Object.keys(filters).length) $("range").textContent += n === undefined ? " · conto…" : " con i filtri";
  const more = n == null ? rows.length === size() : end < n;
  $<HTMLButtonElement>("first").disabled = $<HTMLButtonElement>("prev").disabled = from === 0;
  $<HTMLButtonElement>("next").disabled = !rows.length || !more;
  $<HTMLButtonElement>("last").disabled = n == null || !more;
}

function keepAddress(t: Table): void {
  const url = new URL(location.href);
  url.searchParams.set("table", t.name);
  url.searchParams.set("row", String(from + 1));
  url.searchParams.set("size", String(size()));
  for (const name of [...url.searchParams.keys()]) if (name.startsWith(FILTER)) url.searchParams.delete(name);
  for (const [name, text] of Object.entries(filters)) url.searchParams.set(FILTER + name, text);
  history.replaceState(null, "", url);
}

// ---- buttons

const byIndex = (index: number): Promise<void> => go(index ? { at: "index", index } : { at: "first" }, index);
/** The rowid of a row shown, when the table can be walked by it. */
const rowidOf = (r: Row | undefined): number | null => (table!.byRowid && r ? r.rowid : null);

$("first").onclick = () => void byIndex(0);
$("next").onclick = () => {
  const rowid = rowidOf(rows.at(-1)), index = from + rows.length;
  void (rowid === null ? byIndex(index) : go({ at: "after", rowid }, index));
};
$("prev").onclick = () => {
  const rowid = rowidOf(rows[0]);
  // near the top: the first page, whole
  void (rowid === null || from <= size() ? byIndex(Math.max(0, from - size())) : go({ at: "before", rowid }, 0));
};
$("last").onclick = () => void (table!.byRowid ? go({ at: "last" }, 0) : byIndex(Math.max(0, (total() ?? 0) - size())));
sizeSelect.onchange = () => { if (table) void byIndex(from); };
$<HTMLFormElement>("jump").onsubmit = (e) => {
  e.preventDefault();
  const wanted = $<HTMLInputElement>("jumpTo").valueAsNumber;
  if (table && wanted >= 1) void byIndex(Math.floor(wanted) - 1);
};
$("noFilters").onclick = () => { setFilters({}); showHead(table!); };
$("again").onclick = () => { tables = []; counts.clear(); void check(); };

$("address").textContent = DB_URL;
void check();
setInterval(() => { if (!document.hidden) void check(); }, CHECK_EVERY);
document.addEventListener("visibilitychange", () => { if (!document.hidden) void check(); });
