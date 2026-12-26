// Kuedro: a solution of a target figure, chosen by figure (forma) and ID, shown in 3D.
// The ID is the Unity game's SolutionId: the position of the solution among the database's solutions
// of that figure (SELECT * FROM solutions WHERE goal='...' LIMIT id,1), 0 = the first.
// URL: viewer.html?goal=Cube4x4x4&id=123 (?db=URL another server, ?db=off only the saved solutions).
import "./webgl-check.js"; // first: stops here with a message if there is no WebGL
import { LEVEL, JOLLY_COLOR } from "./level-data.js";
import { solutionFromRow, shapeKey, countSql, readGoals, inDatabase } from "./game.js";
import { GOAL_NAMES } from "./goal-names.js";
import { dbQuery, firstNumber } from "./db.js";
import { createStage, colorChoice, embedPanel, syncUrl, lookOptions, S } from "./view3d.js";
import { PieceColors } from "./piece-colors.js";
import { colorHex, parseColor } from "./material.js";
import { $ } from "./dom.js";
import type { Cell, Goal, RGB, Solution } from "./game.js";
import type { DbRow } from "./db.js";
import type { Group, MeshStandardMaterial, Vector3 } from "../vendor/three.module.min.js";

/** A piece of the solution on the stage: home is where it sits in the figure, dir the way it moves out. */
interface Shown { name: string; label: string; color: RGB; mat: MeshStandardMaterial; group: Group; home: Vector3; dir: Vector3; visible: boolean }
/** What fetchSolution finds: a solution (from the database or saved with the game) or an error. */
interface Fetched { sol?: Solution; error?: string; total: number | null; where?: "database" | "saved"; row?: DbRow; saved?: number; failure?: string }

/** For the tests: what is shown. */
declare global {
  interface Window {
    kuedroViewer: {
      loaded: { goal: string; id: number; where?: string; pieces: string[]; cells: number } | null;
      view: unknown;
      logos: () => string[];
      colors: () => Record<string, string>;
      flinging: () => boolean;
      explode: (v: number) => void;
    };
  }
}

/** The page's inputs. */
const solId = () => $<HTMLInputElement>("solId"), goalSelect = () => $<HTMLSelectElement>("goal"), explodeRange = () => $<HTMLInputElement>("explode");
const params = new URLSearchParams(location.search);
const fmt = (n: number) => Number(n).toLocaleString("it-IT");

// ------------------------------------------------------------------ database (db.js, as the game)
const counts = new Map<string, number>(); // goal name -> solutions in the database
/** The solutions saved with the game. */
const savedOf = (goal: Goal): (Solution | null)[] => goal.stored || (goal.solution ? [goal.solution] : []);
async function dbCount(goal: Goal): Promise<number> {
  if (!inDatabase(goal)) return savedOf(goal).length;
  if (counts.has(goal.name)) return counts.get(goal.name)!;
  const n = firstNumber(await dbQuery(countSql(goal.name)));
  if (!(n >= 0)) throw new Error("bad count");
  counts.set(goal.name, n);
  return n;
}
/** Solution `id` of the goal: from the database, else from the solutions saved with the game. */
async function fetchSolution(goal: Goal, id: number): Promise<Fetched> {
  if (!inDatabase(goal)) {
    const all = savedOf(goal), total = all.length, sol = all[id];
    return sol ? { sol, total, where: "saved" } : { error: `Le soluzioni di questa forma sono ${fmt(total)}: ID da 0 a ${fmt(Math.max(0, total - 1))}.`, total };
  }
  let failure: string;
  try {
    const total = await dbCount(goal);
    if (id >= total) return { error: `Il database ha ${fmt(total)} soluzioni di questa forma: ID da 0 a ${fmt(Math.max(0, total - 1))}.`, total };
    const rows = await dbQuery(`SELECT * FROM solutions WHERE goal='${goal.name.replace(/'/g, "''")}' LIMIT ${id},1`);
    const sol = Array.isArray(rows) && rows[0] ? solutionFromRow(goal, rows[0]) : null;
    if (sol) return { sol, total, where: "database", row: rows[0] };
    return { error: "Il database ha risposto, ma questa riga non si legge.", total };
  } catch (err) {
    const e = err as Error;
    failure = e.name === "AbortError" ? "non ha risposto in 60 secondi" : e.message === "no database" ? "è spento (?db=off)" : `non risponde (${e.message || e})`;
  }
  const saved = savedOf(goal);
  if (id < saved.length && saved[id]) return { sol: saved[id]!, total: null, where: "saved", saved: saved.length, failure };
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

function clearFigure() {
  stage.dispose(shown.map((p) => p.group));
  figure.clear();
  shown = [];
}

let lastSol: Solution | null = null; // the solution shown, to build it again (with or without the groove)
function showSolution(sol: Solution) {
  lastSol = sol;
  clearFigure();
  const all = Object.values(sol).flat();
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((c) => c[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((c) => c[i])));
  const mid = lo.map((l, i) => (l + hi[i]) / 2);
  const radius = Math.hypot(...hi.map((h, i) => (h - lo[i] + 1) * S)) / 2;
  const order = [...pieceInfo.keys()];
  const names = Object.keys(sol).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  names.forEach((name, i) => {
    const cells = sol[name];
    const info: PieceInfo = pieceInfo.get(name) || { name, pretty: name, color: [0.6, 0.6, 0.6] };
    const jf = name === "J" ? jollyByShape.get(shapeKey(cells)) : null;
    const color = jf ? jf.color : info.color;
    const label = jf ? `Jolly ${jf.name}` : info.pretty ?? name;
    const { group, mat } = stage.piece(cells, colorOf({ name, color }), i + 1, name === "O"); // the logo, as on the real set
    // cells -> world: the figure centred on the origin, standing on the floor (y = 0)
    const home = new THREE.Vector3(-mid[0] * S, (-lo[1] + 0.5) * S, -mid[2] * S);
    const c = [0, 1, 2].map((k) => cells.reduce((s, q) => s + q[k], 0) / cells.length - mid[k]);
    const dir = new THREE.Vector3(c[0], c[1], c[2]).multiplyScalar(S); // from the figure's centre to the piece's
    group.position.copy(home);
    group.userData.piece = name;
    figure.add(group);
    const visible = !hidden.has(name);
    group.visible = visible;
    shown.push({ name, label, color, mat, group, home, dir, visible });
  });
  applyExplode();
  pieceChips();
  stage.frame(radius, (hi[1] - lo[1] + 1) * S / 2);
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
let goals: Goal[] = [];
const goalOf = () => goals.find((g) => g.name === goalSelect().value);
const readId = () => Math.max(0, Math.floor(Number(solId().value) || 0));
let seq = 0;

async function load() {
  const goal = goalOf();
  if (!goal) return;
  const id = readId();
  solId().value = String(id);
  const mine = ++seq;
  status(`Cerco la soluzione ${fmt(id)} di ${GOAL_NAMES[goal.name] || goal.name}…`);
  sync();
  const got = await fetchSolution(goal, id);
  if (mine !== seq) return; // a newer request came meanwhile
  if (got.total != null) solId().max = String(Math.max(0, got.total - 1));
  if (got.error || !got.sol) { status(got.error ?? "", true); return; }
  const sol = got.sol;
  showSolution(sol);
  const label = GOAL_NAMES[goal.name] || goal.name;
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
  window.kuedroViewer.loaded = { goal: goal.name, id, where: got.where, pieces: shown.map((p) => p.name), cells: shown.reduce((s, p) => s + sol[p.name].length, 0) };
}

$("show").addEventListener("click", load);
solId().addEventListener("keydown", (e) => { if (e.key === "Enter") load(); });
goalSelect().addEventListener("change", () => { solId().value = "0"; solId().removeAttribute("max"); load(); });
$("prev").addEventListener("click", () => { solId().value = String(Math.max(0, readId() - 1)); load(); });
$("next").addEventListener("click", () => { const m = Number(solId().max) || Infinity; solId().value = String(Math.min(m, readId() + 1)); load(); });
$("random").addEventListener("click", async () => {
  const goal = goalOf();
  if (!goal) return;
  let n = counts.get(goal.name);
  if (n == null) { try { n = await dbCount(goal); } catch { n = (goal.stored || [goal.solution]).length; } }
  solId().value = String(Math.floor(Math.random() * Math.max(1, n)));
  load();
});
explodeRange().addEventListener("input", () => { applyExplode(); sync(); });
$("spin").addEventListener("click", () => { stage.setSpin(!view.spin); $("spin").classList.toggle("on", view.spin); });
$("spin").classList.toggle("on", view.spin);
$("inertiaBtn").addEventListener("click", () => { stage.setInertia(!stage.hasInertia()); $("inertiaBtn").classList.toggle("on", stage.hasInertia()); });
$("inertiaBtn").classList.toggle("on", stage.hasInertia());
lookOptions(stage, { picker: $<HTMLInputElement>("bgPick"), clear: $("clearBtn"), shadows: $("shadowsBtn"), gap: $<HTMLInputElement>("gapRange"), bevel: $<HTMLInputElement>("bevelRange"), round: $("roundBtn"), light: $<HTMLInputElement>("lightRange"), lightPick: $<HTMLInputElement>("lightPick"), rebuild: () => { if (lastSol) showSolution(lastSol); } });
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
  goal: goalSelect().value, id: String(readId()),
  explode: explodeRange().value !== "0" ? explodeRange().value : "",
  hide: [...hidden].join(","),
  piececolors: chosen.param(),
});
const embed = embedPanel($("embedBtn"), () => syncUrl(options(), stage, monoNow), stage);
function sync() { if (!goalSelect().value) return; syncUrl(options(), stage, monoNow); embed.refresh(); }

window.kuedroViewer = { loaded: null, view, logos: () => figure.children.filter((g) => g.getObjectByName("logo")).map((g) => g.userData.piece), colors: () => Object.fromEntries(shown.map((p) => [p.name, "#" + p.mat.color.getHexString()])), flinging: stage.isFlinging, explode: (v: number) => { explodeRange().value = String(v); applyExplode(); } };

try {
  goals = readGoals(await (await fetch("data/goals.json")).json());
} catch { goals = []; }
if (!goals.length) status("Le forme non si caricano (data/goals.json).", true);
for (const g of goals) {
  const o = document.createElement("option");
  o.value = g.name;
  o.textContent = GOAL_NAMES[g.name] || g.name;
  goalSelect().append(o);
}
const wanted = params.get("goal");
goalSelect().value = (goals.some((g) => g.name === wanted) ? wanted : goals.some((g) => g.name === "Cube4x4x4") ? "Cube4x4x4" : goals[0]?.name) ?? "";
solId().value = String(Math.max(0, Math.floor(Number(params.get("id")) || 0)));
render();
if (goals.length) load();
