// stats.html (published at /stats): the charts of the searches of «Trova le soluzioni»: where the solutions are on the way of
// the search, which stations worked on it, how much each range gave, how many the original database has (original-solutions.ts). What the numbers mean is in search-stats.ts, the drawing
// in charts.ts; nothing here changes the database. Address: ?goal=NAME (in goalsNT) and ?by=tries, plus ?db= and ?dbkey= as in the game.
import "./webgl-check.js"; // first: without WebGL the page is /statsTS
import { createChart } from "./charts.js";
import { DB_URL } from "./db.js";
import { $ } from "./dom.js";
import { drawDoubles, showDoubles } from "./doubles.js";
import { requireLogin } from "./gate.js";
import { createFigureBox } from "./figure-box.js";
import type { Shape } from "./figure-view.js";
import { GOAL_NAMES } from "./goal-names.js";
import { createJollyBox } from "./jolly-box.js";
import { compareText, loadMade, loadOriginals, originalOf, searchOf, type MadeFigures, type Originals } from "./original-solutions.js";
import { byYield, growing, inOrder, inRichest, loadRanges, loadSearches, rangeAt, stations, stretches, type Measure, type Range, type SearchInfo, type Station, type Stretch } from "./search-stats.js";
import { reallyDifferent } from "./solution-tally.js";
import { duration } from "./solutions-search.js";

await requireLogin();

/** The columns of the way, and the stations drawn: the others are together in one bar (the table has them all). */
const STRETCHES = 50, STATIONS = 12;

const number = (n: number): string => Math.round(n).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions);
const short = (n: number): string => (n < 10000 ? number(n) : n.toLocaleString("it-IT", { notation: "compact", maximumFractionDigits: 1 }));
const percent = (share: number, digits = 0): string => (share * 100).toLocaleString("it-IT", { maximumFractionDigits: digits }) + "%";
const some = (n: number, one: string, many: string): string => `${number(n)} ${n === 1 ? one : many}`;
const when = (seconds: number): string => new Date(seconds * 1000).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" });
const nameOf = (goal: string): string => GOAL_NAMES[goal] ?? goal;
/** Exact, but for what was spread on more stretches. */
const about = (n: number): string => number(n) || (n > 0 ? "meno di 1" : "0");

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...content: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...content);
  return e;
}
function fillTable(id: string, head: string[], rows: string[][]): void {
  $(id).replaceChildren(el("thead", "", el("tr", "", ...head.map((h) => el("th", "", h)))),
    el("tbody", "", ...rows.map(([first, ...others]) => el("tr", "", el("th", "", first), ...others.map((t) => el("td", "", t))))));
}

// ---- state

const goalSelect = $<HTMLSelectElement>("goal"), measureSelect = $<HTMLSelectElement>("measure");
const pathChart = createChart($("path")), growChart = createChart($("grow")), yieldChart = createChart($("yield"));
let searches: SearchInfo[] = [], search: SearchInfo | null = null, ranges: Range[] = [];
/** The solutions of the original database; before the answer, and when there is none, why. */
const figure = createFigureBox(), jolly = createJollyBox();
/** The figures of goalsNT. */
let made: MadeFigures | "waiting" | "failed" = "waiting";
let originals: Originals | "waiting" | "failed" = "waiting";
let asked = 0; // the last request: the answers to older ones are dropped
{
  const by = new URLSearchParams(location.search).get("by");
  if (by === "tries") measureSelect.value = by;
}

// ---- the parts of the page

function whyLink(): HTMLElement {
  const a = el("a", "", "perché?");
  a.href = "#doubles";
  return a;
}

/** The tile of the original database for the figure shown. */
function originalTile(s: SearchInfo): [string, string, string] {
  const name = "Nel database originale";
  if (originals === "waiting") return [name, "…", "le sto contando"];
  if (originals === "failed") return [name, "–", "il server non le ha contate"];
  const figure = originalOf(originals, s.goal);
  return figure ? [name, number(figure.total), compareText(figure.total, s)] : [name, "–", "non ha questa figura"];
}

function showTiles(s: SearchInfo, team: Station[]): void {
  const lasted = s.started && s.updated ? (s.updated - s.started) * 1000 : 0, working = team.filter((t) => t.name).length;
  const explored = ranges.reduce((sum, r) => sum + r.weight * (r.done ? 1 : r.share), 0) / (ranges.reduce((sum, r) => sum + r.weight, 0) || 1);
  const tiles: [string, string, string][] = [
    ["Soluzioni trovate", s.found === null ? "–" : number(s.found), s.found === null ? "non contate da una pagina vecchia" : s.twins === null || s.different === null || s.shapes === null ? ""
      : `davvero diverse: ${s.finished ? "" : "circa "}${number(reallyDifferent({ found: s.found, twins: s.twins, different: s.different, shapes: s.shapes }, s.finished))}`],
    originalTile(s),
    ["Percorso esplorato", s.finished ? "100%" : percent(Math.min(explored, 0.999), 1), s.finished ? "ricerca completata" : "ricerca non finita"],
    ["Postazioni", number(working), `${number(ranges.length)} range in tutto`],
    ["Prove fatte", short(s.nodes), s.ms ? `${short(s.nodes / s.ms * 1000)} al secondo per processore` : ""],
    ["Lavoro dei processori", s.ms ? duration(s.ms) : "–", "la somma di tutti"],
    ["Dall'inizio alla fine", lasted ? duration(lasted) : "–", s.started ? `dal ${when(s.started)}, pause comprese` : ""],
  ];
  $("tiles").replaceChildren(...tiles.map(([name, value, more]) => el("div", "", el("dt", "", name), el("dd", "", value, el("small", "", more, ...(name === "Soluzioni trovate" && more ? [" ", whyLink()] : []))))));
}

/** Every figure of the original database, also those without a search. */
function showOriginals(): void {
  const all = originals;
  $("originalsTable").hidden = typeof all === "string";
  if (typeof all === "string") {
    $("originalsNote").textContent = all === "waiting" ? "Conto le soluzioni del database originale: può volerci un po'…" : "Non riesco a contare le soluzioni del database originale. Riprova con «Aggiorna».";
    return;
  }
  const total = all.figures.reduce((sum, f) => sum + f.total, 0);
  $("originalsNote").textContent = `Le tabelle goals e solutions del gioco originale hanno ${some(total, "soluzione", "soluzioni")} di ${some(all.figures.length, "figura", "figure")}. Accanto, quelle trovate da «Trova le soluzioni» per la stessa forma, contate allo stesso modo: ogni riga del database è una soluzione, anche se è doppia o girata.`;
  fillTable("originalsTable", ["Figura", "Database originale", "Trovate", "Confronto"], all.figures.map((f) => {
    const s = searchOf(all, f, searches);
    return [nameOf(f.name), number(f.total), s?.found == null ? "–" : number(s.found), compareText(f.total, s)];
  }));
}

const PATH_MARKS = [0, 0.25, 0.5, 0.75, 1].map((at) => ({ at, text: percent(at) }));
const whereText = (s: Stretch): string => `dal ${percent(s.from)} al ${percent(s.to)} del percorso`;

function showPath(way: Stretch[], measure: Measure, ordered: Range[]): void {
  const combinationAt = (share: number) => ({ ordered, at: rangeAt(ordered, measure, share), where: percent(share, 1) });
  const xName = measure === "tries" ? "percorso, in prove fatte" : "percorso, in combinazioni", total = way.reduce((s, w) => s + w.found, 0);
  const left = measure === "combinations" && way.some((s) => s.explored < 0.999);
  pathChart.show({
    kind: "columns", label: "Soluzioni in ogni tratto del percorso", values: way.map((s) => s.found), done: left ? way.map((s) => s.explored) : undefined,
    y: { max: Math.max(...way.map((s) => s.found)), text: short, name: "soluzioni" }, x: PATH_MARKS, xName,
    tip: (i) => ({ value: `${about(way[i].found)} soluzioni`, lines: [whereText(way[i]), `${short(way[i].nodes)} prove`, ...(left ? [`esplorato: ${percent(way[i].explored)}`] : [])] }),
    onPoint: (share) => figure.point(share === null ? null : combinationAt(share)), onPick: (share) => figure.pin(combinationAt(share)),
  });
  $("pathKey").hidden = !left;
  const empty = way.filter((s) => s.explored > 0.999 && !s.found).length;
  $("pathNote").textContent = !total ? "Ancora nessuna soluzione."
    : `Il percorso va dalla prima all'ultima combinazione, diviso in ${way.length} tratti uguali. Il 10% dei tratti più ricchi contiene il ${percent(inRichest(way, 0.1))} delle soluzioni${left ? " trovate finora" : ""}`
      + (empty ? `; ${some(empty, "tratto esplorato non ne ha nessuna.", "tratti esplorati non ne hanno nessuna.")}` : ".");
  fillTable("pathTable", ["Tratto", "Soluzioni", "Prove", "Esplorato"], way.map((s) => [`${percent(s.from)}–${percent(s.to)}`, about(s.found), number(s.nodes), percent(s.explored)]));

  const sums = growing(way), half = sums.findIndex((v) => v >= 0.5);
  growChart.show({
    kind: "line", label: "Parte delle soluzioni trovata fino a ogni punto del percorso", values: sums,
    y: { max: 1, text: (v) => percent(v), name: "parte delle soluzioni" }, x: PATH_MARKS, xName,
    tip: (i) => ({ value: percent(sums[i], 1), lines: [`delle soluzioni nel primo ${percent(way[i].to)} del percorso`] }),
  });
  $("growNote").textContent = total ? `Metà delle soluzioni${left ? " trovate finora" : ""} sta nel primo ${percent(way[half].to)} del percorso. Dove la linea sale ripida le soluzioni sono fitte, dove è piatta non ce ne sono.` : "";
}

const stationName = (s: Station): string => (s.name ? `Postazione ${s.name.slice(0, 4)}` : "Range a metà");
function showStations(team: Station[]): void {
  const working = team.filter((s) => s.name);
  $("stationsTitle").textContent = working.length === 1 ? "Ci ha lavorato 1 postazione" : `Ci hanno lavorato ${working.length} postazioni`;
  const shown = team.length > STATIONS + 1 ? team.slice(0, STATIONS) : team, others = team.slice(shown.length);
  const bars = shown.map((s) => ({ name: stationName(s), ms: s.ms, nobody: !s.name }));
  if (others.length) bars.push({ name: `Altre ${others.length}`, ms: others.reduce((sum, s) => sum + s.ms, 0), nobody: true });
  const most = Math.max(1, ...bars.map((b) => b.ms));
  $("stations").replaceChildren(...bars.map((b) => {
    const bar = el("i");
    bar.style.width = `calc((100% - 6.5em) * ${b.ms / most})`; // the rest: room for the longest time
    return el("div", b.nobody ? "station nobody" : "station", el("span", "", b.name), el("div", "", bar, el("b", "", duration(b.ms))));
  }));
  fillTable("stationsTable", ["Postazione", "Range", "Prove", "Soluzioni", "Lavoro", "Prove al secondo"],
    team.map((s) => [s.name || "a metà, di nessuno", number(s.ranges), number(s.nodes), number(s.found), duration(s.ms), s.ms ? number(s.nodes / s.ms * 1000) : "–"]));
}

function showYield(): void {
  const groups = byYield(ranges), done = groups.reduce((s, g) => s + g.ranges, 0), none = groups[0].ranges;
  const name = (from: number) => (!from ? "0" : from < 1000 ? `${from}+` : `${from / 1000}K+`); // short, for a phone
  yieldChart.show({
    kind: "columns", label: "Range per numero di soluzioni", values: groups.map((g) => g.ranges), labels: groups.map((g) => number(g.ranges)), gap: 24,
    y: { max: Math.max(...groups.map((g) => g.ranges)), text: short, name: "range" },
    x: groups.map((g, i) => ({ at: (i + 0.5) / groups.length, text: name(g.from) })), xName: "soluzioni nel range",
    tip: (i) => ({ value: `${number(groups[i].ranges)} range`, lines: [groups[i].to ? `con ${number(groups[i].from)}–${number(groups[i].to)} soluzioni` : "senza soluzioni", percent(groups[i].ranges / (done || 1), 1) + " di quelli finiti"] }),
  });
  $("yieldNote").textContent = done ? `Un range è un gruppo di combinazioni che cominciano con gli stessi pezzi. Su ${number(done)} finiti, ${number(none)} (${percent(none / done)}) non hanno nessuna soluzione.` : "Nessun range finito.";
}

function showFigure(): void {
  if (!search) return;
  const shape: Shape = typeof made === "string" ? made : made.get(search.goal) ?? "absent";
  figure.open(nameOf(search.goal), shape, search.version);
  jolly.open(search.goal, shape, search.finished);
}

function show(): void {
  if (!search) return;
  const measure = measureSelect.value as Measure, team = stations(ranges), ordered = inOrder(ranges);
  $("charts").hidden = false;
  showTiles(search, team);
  showDoubles(search);
  showFigure();
  showPath(stretches(ordered, measure, STRETCHES), measure, ordered);
  showStations(team);
  showYield();
}

// ---- reading

/** The shapes of the figures; the ones of before stay until the answer, and if there is none. */
async function readShapes(): Promise<void> {
  if (made === "failed") made = "waiting";
  showFigure();
  const answer = await loadMade().catch(() => "failed" as const);
  if (answer !== "failed" || typeof made === "string") made = answer;
  showFigure();
}

/** Apart from the rest: the count is slow, and the charts do not wait for it. */
async function readOriginals(): Promise<void> {
  originals = await loadOriginals(typeof made === "string" ? new Map() : made).catch(() => "failed" as const);
  showOriginals();
  if (search) showTiles(search, stations(ranges));
}

/** Reads the ranges of a figure and draws them; meanwhile the charts of before stay, dimmed. */
async function open(goal: string): Promise<void> {
  const mine = ++asked;
  $("charts").classList.add("old");
  $("note").textContent = "Leggo i range della ricerca…";
  try {
    const list = await loadRanges(goal);
    if (mine !== asked) return;
    search = searches.find((s) => s.goal === goal)!;
    ranges = list;
    $("note").textContent = `Dati letti alle ${new Date().toLocaleTimeString("it-IT")}` + (search.updated ? `, ultimo lavoro ${when(search.updated)}.` : ".");
    show();
    $("charts").classList.remove("old");
    keepAddress();
  } catch (e) {
    if (mine === asked) $("note").textContent = `Non riesco a leggere i range (${(e as Error).message}). Riprova con «Aggiorna».`;
  }
}

/** Reads which figures have a search; the one shown stays, else that of the address, else the last one worked on. */
async function read(): Promise<void> {
  const mine = ++asked;
  if (DB_URL === "off") { $("note").textContent = "La pagina è aperta con ?db=off: non chiede niente al server."; return; }
  $("note").textContent = "Chiedo i dati al server…";
  try {
    const list = await loadSearches();
    if (mine !== asked) return;
    searches = list.filter((s) => s.nodes > 0);
    showOriginals();
  } catch (e) {
    const why = (e as Error).message;
    if (mine === asked) $("note").textContent = /^HTTP/.test(why) ? "Il server risponde, ma non ha la tabella goalsNT_stats: va aggiornato e riavviato." : `Il server non risponde (${why}). Riprova con «Aggiorna».`;
    return;
  }
  const wanted = search?.goal ?? new URLSearchParams(location.search).get("goal"), first = searches.find((s) => s.goal === wanted) ?? searches[0];
  goalSelect.replaceChildren(...searches.map((s) => new Option(`${nameOf(s.goal)}${s.finished ? "" : " (non finita)"}`, s.goal)));
  goalSelect.disabled = !first;
  if (!first) {
    $("charts").hidden = true;
    $("note").textContent = "Nessuna ricerca, per ora: in «Crea una figura» premi «Trova le soluzioni», poi torna qui.";
    return;
  }
  goalSelect.value = first.goal;
  await open(first.goal);
}

function keepAddress(): void {
  const url = new URL(location.href);
  url.searchParams.set("goal", search!.goal);
  if (measureSelect.value === "tries") url.searchParams.set("by", "tries"); else url.searchParams.delete("by");
  history.replaceState(null, "", url);
}

goalSelect.onchange = () => void open(goalSelect.value).then(() => jolly.count());
measureSelect.onchange = () => { show(); if (search) keepAddress(); };
/** The slow counts come last: a server busy with them would keep the figure and the charts waiting. */
async function readAll(): Promise<void> {
  if (DB_URL === "off") return read();
  originals = "waiting";
  showOriginals();
  await Promise.all([read(), readShapes()]);
  if (search) await jolly.count();
  await readOriginals();
}
$("again").onclick = () => void readAll();
drawDoubles();
void readAll();
