// Kuedro: a solution of a target figure, chosen by figure (forma) and ID, shown in 3D.
// The ID is the Unity game's SolutionId: the position of the solution among the database's solutions
// of that figure (SELECT * FROM solutions WHERE goal='...' LIMIT id,1), 0 = the first.
// The figures made with build.html (table goalsNT) have their solutions in solutionsNT: &table=goalsNT.
// Published at /viewer and /viewerTS (scripts/build.mjs).
// URL: viewer.html?goal=Cube4x4x4&id=123 (?db=URL another server, ?db=off only the saved solutions).
import "./old-address.js"; // before all: the page may have to open elsewhere
import "./webgl-check.js"; // stops here with a message if there is no WebGL
import { LEVEL, JOLLY_COLOR } from "./level-data.js";
import { solutionFromRow, shapeKey, countSql, readGoals, inDatabase } from "./game.js";
import { GOAL_NAMES } from "./goal-names.js";
import { dbQuery, firstNumber } from "./db.js";
import { createStage, colorChoice, embedPanel, syncUrl, lookOptions, RED, S } from "./view3d.js";
import { newGoals, type NewGoal } from "./goal-sources.js";
import { newRow, newTotal } from "./solutions-db.js";
import { PieceColors } from "./piece-colors.js";
import { panelTabs } from "./panel-tabs.js";
import { createViewerPrint } from "./viewer-print.js";
import { colorHex, parseColor } from "./material.js";
import { $ } from "./dom.js";
import type { Cell, Goal, RGB, Solution } from "./game.js";
import type { DbRow } from "./db.js";
import type { Group, MeshStandardMaterial, Vector3 } from "../vendor/three.module.min.js";

/** A piece of the solution on the stage: home is where it sits in the figure, dir the way it moves out. */
interface Shown { name: string; cells: Cell[]; label: string; color: RGB; mat: MeshStandardMaterial; group: Group; home: Vector3; dir: Vector3; visible: boolean }
/** What fetchSolution finds: a solution (from the database or saved with the game) or an error. */
interface Fetched { sol?: Solution; error?: string; total: number | null; where?: "database" | "saved"; row?: DbRow; saved?: number; failure?: string }

/** For the tests: what is shown. */
declare global {
  interface Window {
    kuedroViewer: {
      loaded: { goal: string; table: string; id: number; where?: string; pieces: string[]; cells: number } | null;
      view: unknown;
      logos: () => string[];
      colors: () => Record<string, string>;
      printed: () => string[];
      cubes: () => number;
      flinging: () => boolean;
      explode: (v: number) => void;
    };
  }
}

/** The page's inputs. */
const solId = () => $<HTMLInputElement>("solId"), goalSelect = () => $<HTMLSelectElement>("goal"), explodeRange = () => $<HTMLInputElement>("explode");
const params = new URLSearchParams(location.search);
const fmt = (n: number) => Number(n).toLocaleString("it-IT");

// ------------------------------------------------------------------ figures of «Forma», by table
/** A table of figures: its group's name in «Forma», and how to ask for the solutions of one. */
interface Table { group: string; total: (goal: Goal) => Promise<number>; row: (goal: Goal, index: number) => Promise<DbRow | null> }
const TABLES = {
  goals: {
    group: "Figure del gioco (goals)",
    total: async (goal) => firstNumber(await dbQuery(countSql(goal.name))),
    row: async (goal, index) => (await dbQuery(`SELECT * FROM solutions WHERE goal='${goal.name.replace(/'/g, "''")}' LIMIT ${index},1`))[0] ?? null,
  },
  goalsNT: {
    group: "Figure create (goalsNT)",
    total: (goal) => newTotal(goal as Goal & NewGoal),
    row: (goal, index) => newRow(goal as Goal & NewGoal, index),
  },
} satisfies Record<string, Table>;
type TableName = keyof typeof TABLES;
/** A figure to choose. The two tables may have figures with the same name: key is unique. */
interface Choice { key: string; table: TableName; label: string; goal: Goal }
const choices = new Map<string, Choice>();
const choiceKey = (table: TableName, name: string) => (table === "goals" ? name : `${table}:${name}`);
const chosenFigure = () => choices.get(goalSelect().value);

/** Adds the figures of a table to «Forma», in a group of their own. */
function addChoices(table: TableName, goals: Goal[]) {
  if (!goals.length) return;
  const group = document.createElement("optgroup");
  group.label = TABLES[table].group;
  for (const goal of goals) {
    const choice: Choice = { key: choiceKey(table, goal.name), table, label: (table === "goals" && GOAL_NAMES[goal.name]) || goal.name, goal };
    choices.set(choice.key, choice);
    group.append(new Option(choice.label, choice.key));
  }
  goalSelect().append(group);
}
/** The figures of goalsNT. Throws if the server does not answer or has no such table. */
const createdGoals = async (): Promise<(Goal & NewGoal)[]> => [...(await newGoals()).values()].map((g) => ({ ...g, solutions: 0, solution: null }));

// ------------------------------------------------------------------ database (db.js, as the game)
const counts = new Map<string, number>(); // key of the figure -> solutions in the database
/** The solutions saved with the game. */
const savedOf = (goal: Goal): (Solution | null)[] => goal.stored || (goal.solution ? [goal.solution] : []);
/** The number is asked once, and again when it does not reach `id`: those of solutionsNT grow while a search goes on. */
async function dbCount({ key, table, goal }: Choice, id = 0): Promise<number> {
  if (!inDatabase(goal)) return savedOf(goal).length;
  const known = counts.get(key);
  if (known !== undefined && id < known) return known;
  const n = await TABLES[table].total(goal);
  if (!(n >= 0)) throw new Error("bad count");
  counts.set(key, n);
  return n;
}
/** Solution `id` of the figure: from the database, else from the solutions saved with the game. */
async function fetchSolution(choice: Choice, id: number): Promise<Fetched> {
  const { goal, table } = choice;
  if (!inDatabase(goal)) {
    const all = savedOf(goal), total = all.length, sol = all[id];
    return sol ? { sol, total, where: "saved" } : { error: `Le soluzioni di questa forma sono ${fmt(total)}: ID da 0 a ${fmt(Math.max(0, total - 1))}.`, total };
  }
  let failure: string;
  try {
    // together: on the slow server counting takes long too
    const asked = TABLES[table].row(goal, id);
    asked.catch(() => {}); // told below, if it is waited for
    const total = await dbCount(choice, id);
    if (!total) return { error: "Di questa forma non c'è ancora nessuna soluzione nel database: si cercano con «Trova le soluzioni» in «Crea una figura».", total };
    if (id >= total) return { error: `Il database ha ${fmt(total)} soluzioni di questa forma: ID da 0 a ${fmt(Math.max(0, total - 1))}.`, total };
    const row = await asked, sol = row && solutionFromRow(goal, row);
    if (sol) return { sol, total, where: "database", row };
    return { error: "Il database ha risposto, ma questa riga non si legge.", total };
  } catch (err) {
    const e = err as Error;
    failure = e.name === "AbortError" ? "non ha risposto in 60 secondi" : e.message === "no database" ? "è spento (?db=off)" : `non risponde (${e.message || e})`;
  }
  const saved = savedOf(goal);
  if (id < saved.length && saved[id]) return { sol: saved[id]!, total: null, where: "saved", saved: saved.length, failure };
  if (!saved.length) return { error: `Il database ${failure}: le soluzioni di questa forma sono solo lì.`, total: null };
  return { error: `Il database ${failure}: con il gioco ${saved.length === 1 ? "è salvata solo la soluzione con ID 0" : `sono salvate le soluzioni con ID da 0 a ${saved.length - 1}`}.`, total: null };
}

// ------------------------------------------------------------------ scene (view3d.js)
const explodeK = () => Number(explodeRange().value) / 100 * 1.2;
const stage = createStage($<HTMLCanvasElement>("view"), { extraZoom: () => 1 + explodeK() * 0.9, onViewChange: () => sync() }); // an exploded figure is larger
// ?explode=0..100, ?hide=X,T,J (pieces hidden)
explodeRange().value = String(Math.min(100, Math.max(0, Number(params.get("explode")) || 0)));
const hidden = new Set((params.get("hide") || "").split(",").map((t) => t.trim()).filter(Boolean));
const { THREE, view, render } = stage;
const figure = new THREE.Group();
stage.scene.add(figure);

let mono: RGB | null = null; // one colour for every piece, or null for their own (colorChoice below)
const chosen = new PieceColors(params); // the colours chosen piece by piece
/** The colour a piece is shown with: the one chosen for it, else the one for all, else its own. */
const colorOf = (p: { name: string; color: RGB }): RGB => chosen.get(p.name) ?? mono ?? p.color;
type PieceInfo = { name: string; pretty?: string; color: RGB };
const pieceInfo = new Map<string, PieceInfo>([...LEVEL.pieces.map((p): [string, PieceInfo] => [p.name, p]), ["J", { name: "J", pretty: "Jolly", color: JOLLY_COLOR }]]);
const jollyByShape = new Map((LEVEL.jollyForms ?? []).map((f) => [shapeKey(f.cells), f]));
let shown: Shown[] = [];
const print = createViewerPrint(stage, params, () => sync()); // the print on the sides of the figure

function clearFigure() {
  stage.dispose(figure.children);
  figure.clear();
  shown = [];
}

let redraw = () => {}; // builds again what is shown (with or without the groove)
/** The print on what is shown: the figure's own, or the one chosen. */
const drawPrint = (list: { group: Group; cells: Cell[] }[]) => print.show(shownKey, String(choices.get(shownKey)?.goal.opts?.print ?? ""), list);
/** Where these cells go on the stage. mid: their centre, in cells; home: what puts it on the origin, standing on the floor (y = 0). */
function placeOf(all: Cell[]) {
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((c) => c[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((c) => c[i])));
  const mid = lo.map((l, i) => (l + hi[i]) / 2);
  return {
    mid, home: new THREE.Vector3(-mid[0] * S, (-lo[1] + 0.5) * S, -mid[2] * S),
    frame: () => stage.frame(Math.hypot(...hi.map((h, i) => (h - lo[i] + 1) * S)) / 2, (hi[1] - lo[1] + 1) * S / 2),
  };
}
/** The figure alone, cube by cube: while its solution is looked for, and when there is none. */
function showShape(goal: Goal) {
  const { cells } = goal;
  redraw = () => showShape(goal);
  clearFigure();
  const { home, frame } = placeOf(cells);
  drawPrint(cells.map((c) => {
    const { group } = stage.piece([c], RED, c[0] * 7 + c[1] * 31 + c[2] * 13 + 1); // other veins for each cube
    group.position.copy(home);
    figure.add(group);
    return { group, cells: [c] };
  }));
  pieceChips();
  frame();
}
function showSolution(sol: Solution) {
  redraw = () => showSolution(sol);
  clearFigure();
  const { mid, home: place, frame } = placeOf(Object.values(sol).flat());
  const order = [...pieceInfo.keys()];
  const names = Object.keys(sol).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  names.forEach((name, i) => {
    const cells = sol[name];
    const info: PieceInfo = pieceInfo.get(name) || { name, pretty: name, color: [0.6, 0.6, 0.6] };
    const jf = name === "J" ? jollyByShape.get(shapeKey(cells)) : null;
    const color = jf ? jf.color : info.color;
    const label = jf ? `Jolly ${jf.name}` : info.pretty ?? name;
    const { group, mat } = stage.piece(cells, colorOf({ name, color }), i + 1, name === "O"); // the logo, as on the real set
    const home = place.clone();
    const c = [0, 1, 2].map((k) => cells.reduce((s, q) => s + q[k], 0) / cells.length - mid[k]);
    const dir = new THREE.Vector3(c[0], c[1], c[2]).multiplyScalar(S); // from the figure's centre to the piece's
    group.position.copy(home);
    group.userData.piece = name;
    figure.add(group);
    const visible = !hidden.has(name);
    group.visible = visible;
    shown.push({ name, cells, label, color, mat, group, home, dir, visible });
  });
  drawPrint(shown);
  applyExplode();
  pieceChips();
  frame();
}

function applyExplode() {
  const k = explodeK();
  for (const p of shown) p.group.position.copy(p.home).addScaledVector(p.dir, k);
  // pieces pushed down would sink in the floor: the whole figure goes up instead
  const top = Math.max(0, ...shown.map((p) => -p.dir.y * k));
  for (const p of shown) p.group.position.y += top;
  render();
}

/** Paints the pieces again after a change of colour. */
function paint() {
  for (const p of shown) { const c = colorOf(p); p.mat.color.setRGB(c[0], c[1], c[2]); p.mat.emissive.setRGB(c[0], c[1], c[2]); }
  $("pieceColorsReset").hidden = !chosen.any;
  render();
  sync();
}

/** A chip for each piece: the square chooses its colour, the name hides or shows it. */
function pieceChips() {
  const box = $("pieces");
  box.textContent = "";
  $("pieceColorsReset").hidden = !chosen.any;
  for (const p of shown) {
    const chip = document.createElement("span");
    chip.className = "chip chip--piece" + (p.visible ? "" : " off");
    chip.dataset.piece = p.name;
    const pick = document.createElement("input");
    pick.type = "color";
    pick.value = colorHex(colorOf(p));
    pick.title = "Scegli il colore del pezzo";
    pick.setAttribute("aria-label", `Colore del pezzo ${p.label}`);
    pick.addEventListener("input", () => {
      const c = parseColor(pick.value);
      if (c) { chosen.set(p.name, c); paint(); } // the chips stay: the picker is open on this one
    });
    const b = document.createElement("button");
    b.title = "Nascondi o mostra il pezzo";
    b.textContent = p.label;
    chip.append(pick, b);
    b.addEventListener("click", () => {
      p.visible = !p.visible;
      p.group.visible = p.visible;
      if (p.visible) hidden.delete(p.name); else hidden.add(p.name);
      chip.classList.toggle("off", !p.visible);
      render();
      sync();
    });
    box.append(chip);
  }
}

// ------------------------------------------------------------------ UI
const status = (text: string, err = false) => { $("status").textContent = text; $("status").classList.toggle("err", err); };
const readId = () => Math.max(0, Math.floor(Number(solId().value) || 0));
let seq = 0;
let shownKey = ""; // the figure shown, with a solution or alone

async function load() {
  const choice = chosenFigure();
  if (!choice) return;
  const { goal, label, table } = choice, id = readId();
  solId().value = String(id);
  const mine = ++seq;
  status(`Cerco la soluzione ${fmt(id)} di ${label}…`);
  // never an empty view, nor the pieces of another figure, for as long as the server takes to answer
  if (shownKey !== choice.key) { shownKey = choice.key; showShape(goal); }
  sync();
  const got = await fetchSolution(choice, id);
  if (mine !== seq) return; // a newer request came meanwhile
  if (got.total != null) solId().max = String(Math.max(0, got.total - 1));
  if (got.error || !got.sol) {
    status(got.error ?? "", true);
    return;
  }
  const sol = got.sol;
  showSolution(sol);
  status(got.where === "database"
    ? `${label}, soluzione ID ${fmt(id)} di ${fmt(got.total ?? 0)} nel database.`
    : !inDatabase(goal) ? `${label}, soluzione ID ${fmt(id)} di ${fmt(got.total ?? 0)}.`
    : `${label}, soluzione ID ${fmt(id)} (il database ${got.failure}: soluzione salvata con il gioco).`);
  // a row that does not give the whole figure: say which pieces are missing, the rest is shown
  const missing = [...pieceInfo.keys()].filter((n) => !sol[n]);
  const cubes = Object.values(sol).reduce((n, c) => n + c.length, 0);
  if (missing.length || cubes !== goal.cells.length)
    status(`${$("status").textContent} Attenzione: la riga non dà la figura intera (${cubes} cubetti su ${goal.cells.length}${missing.length ? ", mancano " + missing.join(", ") : ""}).`, true);
  if (got.row) console.info("Riga del database", got.row);
  window.kuedroViewer.loaded = { goal: goal.name, table, id, where: got.where, pieces: shown.map((p) => p.name), cells: shown.reduce((s, p) => s + sol[p.name].length, 0) };
}

panelTabs($("tabs"));
$("show").addEventListener("click", load);
solId().addEventListener("keydown", (e) => { if (e.key === "Enter") load(); });
goalSelect().addEventListener("change", () => { solId().value = "0"; solId().removeAttribute("max"); load(); });
$("prev").addEventListener("click", () => { solId().value = String(Math.max(0, readId() - 1)); load(); });
$("next").addEventListener("click", () => { const m = Number(solId().max) || Infinity; solId().value = String(Math.min(m, readId() + 1)); load(); });
$("random").addEventListener("click", async () => {
  const choice = chosenFigure();
  if (!choice) return;
  const { goal } = choice;
  let n = counts.get(choice.key);
  if (n == null) { try { n = await dbCount(choice); } catch { n = (goal.stored || [goal.solution]).length; } }
  solId().value = String(Math.floor(Math.random() * Math.max(1, n)));
  load();
});
explodeRange().addEventListener("input", () => { applyExplode(); sync(); });
$("spin").addEventListener("click", () => { stage.setSpin(!view.spin); $("spin").classList.toggle("on", view.spin); });
$("spin").classList.toggle("on", view.spin);
$("inertiaBtn").addEventListener("click", () => { stage.setInertia(!stage.hasInertia()); $("inertiaBtn").classList.toggle("on", stage.hasInertia()); });
$("inertiaBtn").classList.toggle("on", stage.hasInertia());
lookOptions(stage, { picker: $<HTMLInputElement>("bgPick"), clear: $("clearBtn"), shadows: $("shadowsBtn"), gap: $<HTMLInputElement>("gapRange"), bevel: $<HTMLInputElement>("bevelRange"), round: $("roundBtn"), light: $<HTMLInputElement>("lightRange"), lightPick: $<HTMLInputElement>("lightPick"), rebuild: () => redraw() });
$("reset").addEventListener("click", stage.resetView);
const monoNow = colorChoice($("colors"), $<HTMLInputElement>("colorPick"), (one) => {
  mono = one;
  pieceChips();
  paint();
});
mono = monoNow();
$("pieceColorsReset").addEventListener("click", () => { chosen.clear(); pieceChips(); paint(); });

/** Every option of the page, in its address and in the embed panel. */
const options = () => ({
  goal: chosenFigure()?.goal.name, table: chosenFigure()?.table === "goalsNT" ? "goalsNT" : "", id: String(readId()),
  explode: explodeRange().value !== "0" ? explodeRange().value : "",
  hide: [...hidden].join(","),
  piececolors: chosen.param(), ...print.params(),
});
const embed = embedPanel($("embedBtn"), () => syncUrl(options(), stage, monoNow), stage);
function sync() { if (!goalSelect().value) return; syncUrl(options(), stage, monoNow); embed.refresh(); }

window.kuedroViewer = { loaded: null, view, logos: () => figure.children.filter((g) => g.getObjectByName("logo")).map((g) => g.userData.piece), printed: print.printed, cubes: () => (shown.length ? 0 : figure.children.length), colors: () => Object.fromEntries(shown.map((p) => [p.name, "#" + p.mat.color.getHexString()])), flinging: stage.isFlinging, explode: (v: number) => { explodeRange().value = String(v); applyExplode(); } };

// The figures of the game at once, those of goalsNT when the server answers: only an address that asks for one waits.
const wantedName = params.get("goal") ?? "", wantsCreated = params.get("table") === "goalsNT";
solId().value = String(Math.max(0, Math.floor(Number(params.get("id")) || 0)));
render();
const created = createdGoals();
created.catch(() => {}); // told below, if it was asked for
let gameGoals: Goal[] = [];
try { gameGoals = readGoals(await (await fetch(new URL("../data/goals.json", import.meta.url))).json()); } catch { /* told below */ }
if (wantsCreated) {
  status("Cerco le figure create…");
  const list = await created.catch(() => null);
  addChoices("goals", gameGoals);
  if (list) addChoices("goalsNT", list);
  goalSelect().value = choiceKey("goalsNT", wantedName);
  // not found: nothing chosen, and the address stays as it is, to try again
  if (chosenFigure()) load();
  else status(list ? `La figura «${wantedName}» non è nella tabella goalsNT: scegline un'altra in «Forma».` : "Il database non risponde: le figure create (goalsNT) non si possono leggere.", true);
} else {
  addChoices("goals", gameGoals);
  goalSelect().value = [wantedName, "Cube4x4x4"].find((name) => choices.has(name)) ?? gameGoals[0]?.name ?? "";
  if (gameGoals.length) load(); else status("Le forme non si caricano (data/goals.json).", true);
  created.then((list) => addChoices("goalsNT", list), () => {});
}
