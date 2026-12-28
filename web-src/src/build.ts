// Kuedro: the page where the player makes a new figure (build.html, published at /build and /buildTS), cube by cube in 3D. With 64 cubes the
// page looks for a solution; the figure is kept in this browser (figures.ts) and the game lists it with its own.
// URL: /build/?goal=mia-CODE&title=NAME opens a figure to change it.
import "./webgl-check.js"; // first: stops here with a message if there is no WebGL
import { LEVEL } from "./level-data.js";
import { createStage, GAP, RED, S } from "./view3d.js";
import { $ } from "./dom.js";
import { inDatabase, key, type Cell, type Goal } from "./game.js";
import { GOAL_NAMES } from "./goal-names.js";
import { findSolution, type Search, type SearchResult } from "./solver.js";
import {
  CUBES, MAX_SIDE, cleanTitle, codeOf, codeOfName, decodeFigure, deleteFigure, encodeFigure, goalName, isCustomName,
  loadFigures, normalise, partsFit, printFor, saveFigure, shapeCode, shapeCodeOf, sides, solutionOf, type CustomFigure,
} from "./figures.js";
import { createdGoals, forgetNewGoals } from "./goal-sources.js";
import { planSave, planText, type KnownFigure, type SavePlan } from "./save-plan.js";
import { loadSearches, stateText, tableStates, unityCount, type Coverage } from "./search-coverage.js";
import { SolutionCounts } from "./solution-counts.js";
import { createSolutionsDb } from "./solutions-db.js";
import { resetSolutions, sendFigure, sendPrint, sendUnsent, type SearchState } from "./shared-figures.js";
import { searchSolutions, searchStatus, solutionsText, statsLines, statusOf, statusText, waitText, type SearchStatus, type SolutionsSearch } from "./solutions-search.js";
import { createGoalBoxes } from "./build-goal.js";
import { panelTabs } from "./panel-tabs.js";
import { createPrintBox } from "./print-box.js";
import { createPrintPads } from "./print-pads.js";
import { createTagsPanel } from "./build-tags.js";
import { decodePrint } from "./face-print.js";
import { printDecals, type PrintDecals } from "./print-decals.js";
import { createSearchView } from "./search-view.js";
import { requireLogin } from "./gate.js";
import type { Group, Mesh } from "../vendor/three.module.min.js";

await requireLogin();

/** For the tests: the figure, and where things are on the page. */
declare global {
  interface Window {
    kuedroBuild: {
      cells: () => Cell[];
      code: () => string;
      check: () => string;
      /** how many cubes have a part of the print */
      printed: () => number;
      load: (cells: Cell[]) => void;
      /** other cubes for the figure being changed */
      reshape: (cells: Cell[]) => void;
      /** the middle of a square of the floor */
      floorAt: (x: number, z: number) => { x: number; y: number };
      /** the middle of the face of a cube (cell, direction) */
      faceAt: (cell: Cell, dir: Cell) => { x: number; y: number };
    };
  }
}

panelTabs($("panelTabs")); // where the page is narrow (css/build.css); elsewhere both panels are there
const stage = createStage($<HTMLCanvasElement>("view"));
const { THREE } = stage;

// ------------------------------------------------------------------ the figure
// The cells are on a board of MAX_SIDE x MAX_SIDE squares, from the floor (y = 0) up.
/** A cube on the stage. */
interface Cube { cell: Cell; group: Group }
const cubes = new Map<string, Cube>();
const cubesGroup = new THREE.Group();
stage.scene.add(cubesGroup);

const cells = (): Cell[] => [...cubes.values()].map((c) => c.cell);
const onBoard = (c: Cell) => c.every((v) => v >= 0 && v < MAX_SIDE);
/** The middle of a cell on the stage. */
const toWorld = (c: Cell) => new THREE.Vector3((c[0] - (MAX_SIDE - 1) / 2) * S, (c[1] + 0.5) * S, (c[2] - (MAX_SIDE - 1) / 2) * S);

function addCube(cell: Cell) {
  const { group } = stage.piece([[0, 0, 0]], RED, cell[0] * 7 + cell[1] * 31 + cell[2] * 13 + 1);
  group.position.copy(toWorld(cell));
  group.userData.cell = cell;
  cubesGroup.add(group);
  cubes.set(key(cell), { cell, group });
}
function removeCube(cell: Cell) {
  const cube = cubes.get(key(cell));
  if (!cube) return;
  stage.dispose([cube.group]);
  cubesGroup.remove(cube.group);
  cubes.delete(key(cell));
}
/** Puts these cells in the place of the ones there. */
function setCells(list: Cell[]) {
  const want = new Set(list.map(key));
  for (const c of cells()) if (!want.has(key(c))) removeCube(c);
  for (const c of list) if (!cubes.has(key(c))) addCube(c);
}
/** A figure in the middle of the board, on the floor. */
function centred(list: Cell[]): Cell[] {
  if (!list.length) return [];
  const at = normalise(list), dims = sides(at);
  const dx = Math.floor((MAX_SIDE - dims[0]) / 2), dz = Math.floor((MAX_SIDE - dims[2]) / 2);
  return at.map(([x, y, z]) => [x + dx, y, z + dz]);
}

// ------------------------------------------------------------------ the print on its sides
const printBox = createPrintBox({ sides: "printSides", what: "printWhat", text: "printText", button: "chip", on: "sel" }, () => { showPrint(); saveDraft(); });
const printPads = createPrintPads($("printPads"), () => { print?.move(printBox.print.places); saveDraft(); });
let print: PrintDecals | null = null;
/** Puts the print on the cubes as they are now: each one has the part of the picture that falls on it. */
function showPrint() {
  for (const { group } of cubes.values()) {
    const old = group.getObjectsByProperty("name", "print") as Mesh[];
    for (const m of old) { m.removeFromParent(); m.geometry.dispose(); }
  }
  print?.dispose();
  const choice = decodePrint(printBox.code());
  print = choice && cubes.size ? printDecals(choice, cells(), stage.render) : null;
  if (print) for (const { cell, group } of cubes.values()) for (const m of print.on([cell], cell, S, GAP)) group.children[0].add(m);
  printPads.show(printBox.print, cells());
  stage.render();
}

// ------------------------------------------------------------------ changes, undo, draft
const DRAFT = "kuedro.build.draft";
/** What was there before a change. opened: another figure was opened, and this is the one that was being changed, with its name. */
interface Before { cells: Cell[]; opened?: { editing: KnownFigure | null; title: string; typed: boolean } }
const past: Before[] = [];

/** One change of the figure by the player: it can be undone. */
function change(edit: () => void, opened?: Before["opened"]) {
  past.push({ cells: cells(), opened });
  edit();
  changed();
}
function undo() {
  const before = past.pop();
  if (!before) return;
  setCells(before.cells);
  if (before.opened) {
    editing = before.opened.editing;
    setTitle(before.opened.title, editing ? shapeCode(editing.code) : encodeFigure(before.cells), before.opened.typed);
  }
  changed();
}
function changed() {
  told = false;
  frameFigure();
  showPrint();
  startCheck();
  followTitle();
  saveDraft();
  showState();
  stage.render();
}
/** What is being built is kept, so a reload does not lose it. */
function saveDraft() {
  try { localStorage.setItem(DRAFT, JSON.stringify({ code: encodeFigure(cells()), title: titleInput.value, typed: named.typed, print: printBox.code(), editing })); } catch { /* not kept */ }
}
function loadDraft(): { cells: Cell[]; title: string; typed: boolean; print: string; editing: KnownFigure | null } {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT) || "{}");
    const editing = typeof d.editing?.code === "string" ? { code: d.editing.code, title: cleanTitle(d.editing.title) } : null;
    return { cells: decodeFigure(String(d.code)) ?? [], title: cleanTitle(d.title), typed: d.typed === true, print: String(d.print ?? ""), editing };
  } catch { return { cells: [], title: "", typed: false, print: "", editing: null }; }
}

// ------------------------------------------------------------------ the view
const framed = { radius: 0, height: 0 };
/** Keeps the figure in view: the view widens as it grows, and never jumps back while cubes are removed. */
function frameFigure(again = false) {
  const top = Math.max(1, ...cells().map((c) => c[1])) + 1;
  const height = Math.max(again ? 0 : framed.height, top * S / 2);
  const middle = new THREE.Vector3(0, height, 0);
  const far = Math.max(4 * S, ...cells().map((c) => toWorld(c).distanceTo(middle) + S));
  const radius = Math.max(again ? 0 : framed.radius, far);
  if (radius === framed.radius && height === framed.height) return;
  Object.assign(framed, { radius, height });
  stage.frame(radius * 1.1, height);
}

/** The squares of the floor, and an unseen plane over them to find the one touched. */
const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(MAX_SIDE * S, MAX_SIDE * S).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
floorPlane.visible = false; // the ray finds it all the same
stage.scene.add(floorPlane);
{
  const half = MAX_SIDE * S / 2, points: number[] = [];
  for (let i = 0; i <= MAX_SIDE; i++) {
    const a = i * S - half;
    points.push(a, 0, -half, a, 0, half, -half, 0, a, half, 0, a);
  }
  const lines = new THREE.BufferGeometry();
  lines.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  stage.scene.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0x5a4a32, transparent: true, opacity: 0.35 })));
}

// ------------------------------------------------------------------ taps
type Mode = "add" | "remove";
let mode: Mode = "add";
function setMode(m: Mode) {
  mode = m;
  $("modeAdd").classList.toggle("on", m === "add");
  $("modeRemove").classList.toggle("on", m === "remove");
  showGhost(null);
}

/** The cell a tap at this point is about: the free one next to the face touched, or the cube to remove. */
function cellAt(x: number, y: number, m: Mode): Cell | null {
  const hit = stage.hit(x, y, m === "add" ? [cubesGroup, floorPlane] : [cubesGroup]);
  if (!hit) return null;
  if (hit.object === floorPlane) {
    // from below the floor the plane has its back to the viewer and is not hit
    const c = [Math.floor(hit.point.x / S + MAX_SIDE / 2), 0, Math.floor(hit.point.z / S + MAX_SIDE / 2)];
    return onBoard(c) ? c : null;
  }
  const cell = hit.object.parent!.userData.cell as Cell;
  if (m === "remove") return cell;
  // the side of the cube touched: the axis along which the point is farthest from its middle
  const d = hit.point.clone().sub(toWorld(cell)).toArray();
  const axis = [0, 1, 2].reduce((a, b) => (Math.abs(d[b]) > Math.abs(d[a]) ? b : a));
  const next = cell.slice();
  next[axis] += Math.sign(d[axis]);
  return next;
}

function tap(x: number, y: number, m: Mode) {
  if (view.visible) { say(inPlace === "solution" ? "Per cambiare la figura premi «Torna ai cubi»." : "Per cambiare la figura ferma la ricerca o togli «Mostra la ricerca»."); return; }
  const cell = cellAt(x, y, m);
  if (!cell) return;
  if (m === "remove") { change(() => removeCube(cell)); return; }
  if (cubes.has(key(cell))) return;
  if (cell[1] < 0) { say("Sotto il piano non si può costruire."); return; }
  if (!onBoard(cell)) { say(`Il piano finisce qui: una figura è larga al massimo ${MAX_SIDE} cubi.`); return; }
  if (cubes.size >= CUBES) { say(`I cubi sono già ${CUBES}: per spostarne uno, prima toglilo.`); return; }
  change(() => addCube(cell));
}

// the cell under the mouse, see-through: where the cube goes, or the one that goes away
const ghost = new THREE.Mesh(new THREE.BoxGeometry(S * 1.03, S * 1.03, S * 1.03), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }));
ghost.visible = false;
stage.scene.add(ghost);
function showGhost(cell: Cell | null) {
  const show = !!cell && cubesGroup.visible && (mode === "remove" || (onBoard(cell) && cubes.size < CUBES));
  if (!show && !ghost.visible) return;
  ghost.visible = show;
  if (show) { ghost.position.copy(toWorld(cell!)); ghost.material.color.set(mode === "add" ? 0xffffff : 0x202020); }
  stage.render();
}

const canvas = $("view");
let press: { id: number; x: number; y: number; button: number } | null = null;
canvas.addEventListener("pointerdown", (e) => {
  // a second finger: zoom, not a tap
  press = e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button } : null;
});
canvas.addEventListener("pointermove", (e) => {
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) press = null; // the view turns
  if (e.pointerType === "mouse") showGhost(e.buttons ? null : cellAt(e.clientX, e.clientY, mode));
});
canvas.addEventListener("pointerup", (e) => {
  const p = press;
  press = null;
  if (!p || p.id !== e.pointerId || p.button === 1) return;
  tap(e.clientX, e.clientY, p.button === 2 ? "remove" : mode);
  showGhost(null);
});
canvas.addEventListener("pointercancel", () => { press = null; });
canvas.addEventListener("pointerleave", () => showGhost(null));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// ------------------------------------------------------------------ can the 13 pieces make it?
type Check = "short" | "searching" | SearchResult["state"] | "parts";
const check = { state: "short" as Check, code: "", search: null as Search | null, solution: null as Goal["solution"] };

function startCheck() {
  const list = cubes.size ? normalise(cells()) : [], code = encodeFigure(list);
  if (code === check.code) return;
  check.search?.stop();
  leaveSolutions();
  Object.assign(check, { code, search: null, solution: null, state: "short" });
  if (list.length !== CUBES) return;
  if (!partsFit(list)) { check.state = "parts"; return; }
  void askBegun();
  const known = loadFigures().find((f) => shapeCode(f.code) === code && f.solution)?.solution;
  if (known) { Object.assign(check, { state: "found", solution: known }); return; }
  check.state = "searching";
  const search = check.search = findSolution(LEVEL, list);
  search.result.then((r) => {
    if (check.search !== search) return; // the figure changed meanwhile
    check.search = null;
    check.state = r.state;
    if (r.state === "found") check.solution = r.solution;
    showState();
  });
}

const CHECK_TEXT: Record<Exclude<Check, "short">, string> = {
  searching: "64 cubi. Cerco se i 13 pezzi possono comporla…",
  found: "✓ Si può fare: i 13 pezzi compongono questa figura.",
  none: "✗ Impossibile: i 13 pezzi non possono comporre questa figura. Sposta qualche cubo.",
  parts: "✗ Impossibile: nelle parti staccate i pezzi non ci stanno (ognuna deve avere un multiplo di 5 cubi, e una sola 4 in più).",
  unknown: "Non ho trovato una soluzione, ma non è detto che non ci sia: puoi salvarla lo stesso.",
};

// ------------------------------------------------------------------ all its solutions, with the server (solutions-search.ts)
let solutions: SolutionsSearch | null = null;
/** How far the server says the search of this figure is, before taking part in it. */
let begun: SearchState | null = null;
/** Whether the search is complete, as the server said when the figure was opened; null: not known yet. */
let asked: SearchStatus | null = null;
const view = createSearchView(stage, $("looking"), () => { delete solutions?.state.one; showSolutions(); });
const watchBox = $<HTMLInputElement>("watch"), everyBox = $<HTMLSelectElement>("watchEvery");
/** How many solutions to gather before sending them to the server. */
const collectBox = $<HTMLInputElement>("collect");
const collected = () => Math.min(Number(collectBox.max), Math.max(Number(collectBox.min), Math.round(Number(collectBox.value)) || Number(collectBox.defaultValue)));
/** Keeps a choice in this browser, and takes the one of the last time. */
function remember(box: HTMLInputElement | HTMLSelectElement, name: string) {
  const usual = box.value;
  try { box.value = localStorage.getItem(name) ?? usual; } catch { /* the usual one */ }
  if (!box.value) box.value = usual; // a choice there is no more
  box.addEventListener("change", () => { try { localStorage.setItem(name, box.value); } catch { /* not kept */ } });
}
const searching = () => solutions?.state.phase === "searching" || solutions?.state.phase === "stopping";

/** Another figure: the search ends (what it found still goes to the server). */
function leaveSolutions() {
  const old = solutions;
  solutions = begun = asked = null;
  old?.stop();
}
/** «Trova le soluzioni», or «Trova una soluzione» if `one`: keeps the figure, here and on the server, then takes part in the search; pressed again, stops. */
function solve(one = false) {
  if (searching()) { solutions!.stop(); return; }
  if (!save()) return;
  const mine: SolutionsSearch = solutions = searchSolutions(check.code, sending, {
    onChange: () => {
      if (solutions !== mine) return;
      showSolutions();
      view.wait(searching() ? waitText(mine.state) : "");
    },
    onFirst: (text) => {
      // this search is longer than the check: it can find what that one did not
      if (solutions !== mine || check.state !== "unknown") return;
      Object.assign(check, { state: "found", solution: solutionOf(text, normalise(cells())) });
      showState();
    },
    collect: collected,
    one,
    onLook: (look) => { if (solutions === mine) view.look(look); },
  });
  showSolutions();
}
/** The search of this figure may have been begun before, or by others. */
async function askBegun() {
  const code = check.code, status = await searchStatus(code);
  if (code !== check.code || solutions) return;
  asked = status;
  begun = "server" in status ? status.server ?? null : null;
  showSolutions();
}
/** While the server makes its last check of the solutions, it is asked now and then how far it is. */
const CHECK_EVERY = 2000;
let checkTimer = 0;
function followCheck() {
  const running = (solutions?.state.server ?? begun)?.check === "running";
  if (!running || checkTimer || searching()) return;
  checkTimer = window.setTimeout(async () => {
    const code = check.code, status = await searchStatus(code);
    checkTimer = 0;
    if (code === check.code && !searching() && "server" in status && status.server) {
      if (solutions) solutions.state.server = status.server; else begun = status.server;
      asked = status;
    }
    showSolutions(); // and asks again, if it is not over
  }, CHECK_EVERY);
}
/** The figure of the game or of the server on the page, or the first with this shape, if any. */
const gameFigure = () => goals.find((g) => codeOf(g) === figureCode()) ?? goals.find((g) => shapeCodeOf(g) === check.code);
/** Why the solutions of this figure cannot be looked for, or "". */
function whyNot(server: SearchState | null): string {
  if (cubes.size !== CUBES) return `Le soluzioni si cercano con ${CUBES} cubi: ora sono ${cubes.size}.`;
  if (impossible()) return "Questa figura non ha soluzioni.";
  return server?.finished ? solutionsText({ phase: "all", server, waiting: false }) : "";
}

/** What takes solutions off the server is asked again: it is done when pressed a second time within some seconds. */
const SURE = 5000;
function createSure(show: () => void) {
  let asked = "", timer = 0;
  const ask = (what: string) => {
    clearTimeout(timer);
    asked = what;
    if (what) timer = window.setTimeout(() => ask(""), SURE);
    show();
  };
  return {
    /** Whether it was asked for this. */
    asks: (what: string) => !!what && asked === what,
    /** Pressed for this: true if it is the second time. */
    pressed(what: string): boolean {
      const again = asked === what;
      ask(again ? "" : what);
      return again;
    },
  };
}
const clearButton = $<HTMLButtonElement>("clear"), sureToClear = createSure(() => showSolutions()), sureToSave = createSure(() => {});
/** Takes the solutions of this figure and its search off the server: the next search starts from the beginning. */
async function clearSolutions() {
  if (!sureToClear.pressed(check.code)) return;
  clearButton.disabled = true;
  const code = check.code, removed = await resetSolutions(code);
  clearButton.disabled = false;
  if (removed === null) { say("Il server non risponde, o va aggiornato: le soluzioni sono ancora lì."); return; }
  if (code === check.code) {
    solutions = begun = null;
    asked = { is: "never" };
    showSolutions();
  }
  say(removed === 1 ? "Tolta 1 soluzione dal server." : `Tolte ${removed.toLocaleString("it-IT")} soluzioni dal server.`);
}

function showSolutions() {
  const button = $<HTMLButtonElement>("solve"), server = solutions?.state.server ?? begun, no = searching() ? "" : whyNot(server);
  button.textContent = searching() ? "Ferma" : server?.check === "failed" ? "Rifai la ricerca" : server && !server.finished ? "Riprendi la ricerca" : "Trova le soluzioni";
  button.disabled = !!no || solutions?.state.phase === "stopping";
  const oneButton = $<HTMLButtonElement>("solveOne");
  oneButton.hidden = searching();
  oneButton.disabled = !!no;
  oneButton.textContent = solutions?.state.one ? "Trovane un'altra" : "Trova una soluzione";
  const game = gameFigure();
  $("solutions").textContent = no || (solutions ? solutionsText(solutions.state)
    : begun ? solutionsText({ phase: "stopped", server: begun, waiting: false })
    : game && inDatabase(game) ? "Il database del gioco ne ha già: qui si cercano da capo." : "");
  const live = solutions?.state.server, done = live ? statusOf(live) : asked;
  $("searchDone").textContent = done && cubes.size === CUBES && !impossible() ? statusText(done) : "";
  $("stats").hidden = !server || cubes.size !== CUBES;
  $("statsLines").replaceChildren(...(server ? statsLines(server) : []).map((text) => Object.assign(document.createElement("li"), { textContent: text })));
  clearButton.hidden = !server || searching() || cubes.size !== CUBES;
  clearButton.textContent = sureToClear.asks(check.code) ? "Sicuro? Si tolgono per tutti" : "Azzera soluzioni";
  if (server && editing && shapeCode(editing.code) === check.code) onServerNow = { code: check.code, solutions: server.saved ?? server.solutions };
  followCheck();
  showSearch();
}
/** What is in the place of the cubes: the pieces being tried («Mostra la ricerca»), or the solution found («Trova una soluzione»). */
let inPlace: "" | "search" | "solution" = "";
function showSearch() {
  const watched = watchBox.checked && searching();
  solutions?.watch(watched ? Number(everyBox.value) : 0);
  const next = watched ? "search" : !searching() && solutions?.state.one ? "solution" : "";
  if (next === inPlace) return;
  inPlace = next;
  if (next) {
    const list = cells(), lowest = [0, 1, 2].map((i) => Math.min(...list.map((c) => c[i])));
    view.open(normalise(list), toWorld(lowest));
    if (next === "solution") view.show(solutionOf(solutions!.state.one!, normalise(list)));
  } else view.close();
  document.body.classList.toggle("watching", !!next);
  $("figurePanel").inert = !!next; // the figure cannot be changed meanwhile
  cubesGroup.visible = !next;
  showGhost(null);
  stage.render();
}

// ------------------------------------------------------------------ panels
const titleInput = $<HTMLInputElement>("title");
const impossible = () => check.state === "none" || check.state === "parts";
const whole = () => cubes.size === CUBES && !impossible();
const showTags = createTagsPanel({
  code: () => (whole() ? figureCode() : ""),
  goal: () => gameFigure() ?? null,
  keep: () => { if (!figures().some((f) => f.code === figureCode())) save(); },
  say: (text) => say(text),
});
const goalBoxes = createGoalBoxes({ code: () => (whole() ? figureCode() : ""), say: (text) => say(text) });

function status(text: string, err = false) {
  $("status").textContent = text;
  $("status").classList.toggle("err", err);
}
/** A message in the place of the state, until the next change. */
const say = (text: string) => { status(text); told = true; };
/** A message is showing: the result of the check, which comes when it comes, does not wipe it unless it is bad news. */
let told = false;

function showState() {
  const n = cubes.size;
  $("count").textContent = `${n} / ${CUBES}`;
  if (told && !impossible()) { /* the message stays */ }
  else if (check.state !== "short") status(CHECK_TEXT[check.state], impossible());
  else if (!n) status("Tocca il piano per mettere il primo cubo. Trascina per girare la vista.");
  else status(n === CUBES - 1 ? "Manca 1 cubo." : `Mancano ${CUBES - n} cubi.`);
  for (const id of ["save", "play", "link"]) $<HTMLButtonElement>(id).disabled = !whole();
  $<HTMLButtonElement>("undo").disabled = !past.length;
  showSolutions();
  showTags();
  goalBoxes.show();
  showMine();
  showPlan();
}

function showMine() {
  const list = loadFigures();
  const box = $("mine");
  box.hidden = !list.length;
  box.querySelectorAll("button").forEach((b) => b.remove());
  for (const f of list) {
    const b = document.createElement("button");
    b.className = "chip" + (f.code === chosenCode() ? " sel" : "");
    b.textContent = f.title;
    b.title = "Apri questa figura";
    b.addEventListener("click", () => open(decodeFigure(f.code) ?? [], f));
    box.append(b);
  }
  $("delete").hidden = !list.some((f) => f.code === chosenCode());
}

/** The print a figure was saved with, here or on the server. */
const printOf = (g: Goal): string => String(g.opts?.print ?? "");
const knownPrint = (code: string): string => loadFigures().find((f) => f.code === code)?.print || goals.filter((g) => codeOf(g) === code).map(printOf).find(Boolean) || "";
/** Opens a figure to change it; «Annulla» goes back to the one before. Without saying which, it is the one known by this shape, if any. */
function open(list: Cell[], figure?: KnownFigure) {
  const shape = encodeFigure(list), opened = { editing, title: titleInput.value, typed: named.typed };
  editing = figure ? { code: figure.code, title: figure.title } : figures().find((f) => shapeCode(f.code) === shape) ?? null;
  setTitle(editing?.title ?? "", shape);
  printBox.set(knownPrint(editing?.code ?? shape));
  change(() => setCells(centred(list)), opened);
  frameFigure(true);
}

// ------------------------------------------------------------------ which figure it is (save-plan.ts)
/** The figure being changed: the one chosen, or saved last. null: a new one. */
let editing: KnownFigure | null = null;
/** How many solutions the server has of its shape, as far as the page knows. */
let onServerNow = { code: "", solutions: 0 };
const titleOf = (g: Goal) => g.title || GOAL_NAMES[g.name] || "";
/** Every figure there is, once: the game's own, those of this browser, those of the server. */
function figures(): KnownFigure[] {
  const all = new Map<string, KnownFigure>();
  const add = (f: KnownFigure) => { if (!all.has(f.code)) all.set(f.code, f); };
  for (const g of goals) if (!g.custom) add({ code: codeOf(g), title: titleOf(g), game: true });
  for (const { code, title } of loadFigures()) add({ code, title });
  for (const g of goals) add({ code: codeOf(g), title: titleOf(g) });
  return [...all.values()];
}
/** The code of the figure on the page; "" if it is one that was changed and is not saved yet. */
function figureCode(): string {
  if (editing) return shapeCode(editing.code) === check.code ? editing.code : "";
  return figures().find((f) => shapeCode(f.code) === check.code)?.code ?? check.code;
}
/** That of the figure chosen, even if it was changed. */
const chosenCode = () => editing?.code ?? figureCode();
const plan = (): SavePlan => {
  const all = figures();
  return planSave({ shape: check.code, written: titleInput.value, typed: named.typed, editing: editing && (all.find((f) => f.code === editing!.code && f.title === editing!.title) ?? editing), figures: all });
};
/** Says beside the buttons what «Salva» will do, when it is not plain. */
const showPlan = () => { $("saveNote").textContent = whole() ? planText(plan()) : ""; };

/** The shape the name in the box is of (its code), while no figure is chosen; typed: written by the player and not saved yet. */
const named = { code: "", typed: false };
function setTitle(title: string, code: string, typed = false) {
  titleInput.value = title;
  Object.assign(named, { code, typed });
}
/** The box has the name of the figure chosen; without one it follows the shape, unless it holds a name of the player's. */
function followTitle() {
  if (editing) {
    // one of the game has the game's name, even if it was saved by another
    const game = figures().find((f) => f.game && f.code === editing!.code);
    if (game && game.title !== editing.title) {
      editing = game;
      if (!named.typed) setTitle(game.title, named.code);
    }
    return;
  }
  if (titleInput.value && (named.typed || named.code === check.code)) return;
  setTitle(figures().find((f) => shapeCode(f.code) === check.code)?.title ?? "", check.code);
}
/** The figure the page opens with, if it is one there is: code, as the address or the draft say. */
function recognise(code: string) {
  if (editing || past.length) return;
  const same = figures().filter((f) => shapeCode(f.code) === shapeCode(code)), found = same.find((f) => f.code === code) ?? same[0];
  if (!found) return;
  editing = found;
  if (!named.typed) setTitle(found.title, check.code);
}

/** The figure saved last, on its way to the server: whether it got there. */
let sending: Promise<boolean> = Promise.resolve(false);
/** Whether the solutions of the figure being changed go away with its shape, and how many. */
function solutionsLost({ is, from }: SavePlan): number {
  if (is !== "change" || onServerNow.code !== shapeCode(from!.code)) return 0;
  return figures().some((f) => f.code !== from!.code && shapeCode(f.code) === onServerNow.code) ? 0 : onServerNow.solutions;
}
/** Keeps the figure as planSave says; false if it waits to be asked again. */
function save(): boolean {
  const what = plan(), { is, code, title, from } = what, lost = solutionsLost(what);
  if (lost && !sureToSave.pressed(code + title)) {
    say(`«${title}» cambia forma: ${lost === 1 ? "la sua soluzione" : `le sue ${lost.toLocaleString("it-IT")} soluzioni`} sul server si ${lost === 1 ? "toglie" : "tolgono"}. Premi di nuovo per confermare, o scrivi un altro nome per farne una figura nuova.`);
    return false;
  }
  const before = loadFigures().find((f) => f.code === (is === "change" ? from!.code : code)), print = printBox.code(), printSent = before?.printSent;
  const wasPrinted = !!printSent || goals.some((g) => codeOf(g) === (is === "change" ? from!.code : code) && !!printOf(g));
  const figure: CustomFigure = { title, code, solution: check.solution, print, printSent };
  if (is === "change") Object.assign(figure, { fresh: true, replaces: [from!.code, ...(before?.replaces ?? [])] });
  else if (is === "keep") Object.assign(figure, before?.sent ? {} : { fresh: before?.fresh, replaces: before?.replaces });
  else if (is === "copy" || named.typed || code !== shapeCode(code)) figure.fresh = true;
  const ok = saveFigure(figure, is === "change" ? from!.code : code);
  if (is === "change") {
    goals = goals.filter((g) => codeOf(g) !== from!.code);
    for (const { opened } of past) if (opened?.editing?.code === from!.code) opened.editing = { code, title };
  }
  editing = { code, title };
  setTitle(title, check.code);
  saveDraft();
  showState();
  const kind = { keep: "salvata", change: "salvata con la forma nuova", copy: `salvata: è una copia, «${from?.title}» resta com'è`, new: "salvata" }[is];
  const alike = is !== "keep" && what.alike.length ? ` Attenzione: ha la stessa forma di «${what.alike[0].title}».` : "";
  const saved = ok ? `«${title}» ${kind}: la trovi nel gioco, nel menu delle figure.${alike}` : "";
  if (ok) say(saved);
  else status("Il browser non permette di salvare: usa «Copia link» per tenerla.", true);
  const own = is === "keep" && !!from?.game; // the server may know the game's figure by another name
  const sent = sending.then(() => sendFigure(figure, own));
  sending = sent.then((there) => there !== null);
  void sent.then(async (there) => {
    // the print goes after the figure it is of
    const printed = !there || !(print || wasPrinted) || (await sendPrint(there.code, print));
    if (there) {
      if (editing?.code === code) { // the server may know it by another name, or have given the code to another
        editing = { code: there.code, title: there.name };
        if (!named.typed) setTitle(there.name, named.code);
        saveDraft();
      }
      await loadCreated();
      goalBoxes.reload();
      showMine();
      showPlan();
    }
    if ($("status").textContent !== saved) return; // something newer is told
    say(!there ? saved + " Il server non l'ha presa (non risponde, o va aggiornato): per ora è solo in questo browser."
      : there.outdated ? saved + " Il server va aggiornato: lì c'è ancora anche quella di prima."
      : !printed ? saved + " È anche sul server, ma la serigrafia per ora è solo in questo browser: il server va aggiornato."
      : there.name === title ? saved + " È anche sul server, per tutti."
      : `Salvata. Sul server questa figura si chiama «${there.name}»: con un altro nome «Salva» ne crea un clone.`);
  });
  return true;
}

/** The game, as the page links it: next to it in the sources, ../web/ or ../webTS/ once built (scripts/build.mjs). */
const GAME = $<HTMLAnchorElement>("toGame").href;
/** The game's address: with this figure, or (none) as it was before coming here. */
function gameUrl(figure: boolean): string {
  const q = new URLSearchParams(location.search);
  q.delete("goal");
  q.delete("title");
  q.delete("print");
  if (figure) {
    q.set("goal", goalName(figureCode() || check.code));
    q.set("title", cleanTitle(titleInput.value) || "Figura");
    if (printBox.code()) q.set("print", printBox.code());
  }
  const u = new URL(GAME);
  u.search = q.toString();
  return u.href;
}

$("modeAdd").addEventListener("click", () => setMode("add"));
$("modeRemove").addEventListener("click", () => setMode("remove"));
$("undo").addEventListener("click", undo);
$("reset").addEventListener("click", () => { frameFigure(true); stage.resetView(); });
$("solve").addEventListener("click", () => solve());
$("solveOne").addEventListener("click", () => solve(true));
clearButton.addEventListener("click", clearSolutions);
watchBox.addEventListener("change", showSearch);
everyBox.addEventListener("change", showSearch);
remember(everyBox, "kuedro.watchEvery");
collectBox.addEventListener("change", () => { collectBox.value = String(collected()); });
remember(collectBox, "kuedro.collect");
$("save").addEventListener("click", save);
// the figure is in the address too, so the game opens it even where nothing can be kept
$("play").addEventListener("click", () => { if (save()) location.href = gameUrl(true); });
$("link").addEventListener("click", async () => {
  const url = gameUrl(true);
  try { await navigator.clipboard.writeText(url); say("Link copiato: chi lo apre gioca questa figura."); } catch { say(url); }
});
$("delete").addEventListener("click", () => {
  const f = loadFigures().find((x) => x.code === chosenCode());
  if (!f) return;
  deleteFigure(f.code);
  showState();
  say(`«${f.title}» tolta dalle figure salvate. I cubi sono ancora qui: «Salva» la rimette.${f.sent ? " Sul server resta." : ""}`);
});
titleInput.addEventListener("input", () => { named.typed = true; saveDraft(); showPlan(); });
window.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z" || e.target === titleInput) return;
  e.preventDefault();
  undo();
});
$<HTMLAnchorElement>("toGame").href = gameUrl(false);

// «Seleziona…»: the figure to change, or the empty floor for a new one
const startFrom = $<HTMLSelectElement>("startFrom");
const option = (value: string, text: string, to: HTMLElement = startFrom) => to.append(new Option(text, value));
const group = (label: string) => {
  const g = document.createElement("optgroup");
  g.label = label;
  startFrom.append(g);
  return g;
};
option("", "Seleziona…");
option("empty", "Nuova (piano vuoto)");
let goals: Goal[] = [];
/** Whether the solutions of the figure's own table are all there; a list can show no colours but these. */
const DOTS: Record<Coverage["is"], string> = { done: "🟢", checking: "🔵", open: "🟠", error: "🔴", none: "⚪", waiting: "⚪" };
const counts = new SolutionCounts(createSolutionsDb(() => true), {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not kept */ } },
});
/** Writes beside each figure of the list how many solutions every table has, and the state of those not complete. */
async function labelOptions() {
  const unity = goals.filter(inDatabase), byCode = new Map(unity.map((g) => [codeOf(g), g]));
  const [searches] = await Promise.all([loadSearches(), counts.countAll(unity)]);
  const byName = new Map(goals.map((g) => [g.name, g]));
  for (const o of startFrom.querySelectorAll<HTMLOptionElement>("optgroup option")) {
    const g = byName.get(o.value);
    if (!g) continue;
    const same = byCode.get(codeOf(g));
    const states = tableStates(g, inDatabase(g) ? "goals" : g.source ?? "file", unityCount(same && counts.known(same)), searches);
    const known = states.filter(({ is }) => is !== "none");
    const text = `${DOTS[known[0]?.is ?? "none"]} ${titleOf(g) || g.name}${known.length ? ` (${known.map(stateText).join(", ")})` : ""}`;
    if (o.textContent !== text) o.textContent = text; // the list may be open
  }
}
/** The figures made with this page, as the server has them now: at the start, and after each one saved. */
let created: HTMLOptGroupElement | null = null;
async function loadCreated() {
  forgetNewGoals();
  const made = await createdGoals();
  if (!made?.length) return; // no answer: those of before
  goals = [...goals.filter((g) => !g.custom), ...made];
  created ??= group("Figure create (goalsNT)");
  created.replaceChildren();
  for (const g of made) option(g.name, g.title!, created);
  void labelOptions();
}
startFrom.addEventListener("focus", () => { labelOptions(); }); // the searches go on, also elsewhere
startFrom.addEventListener("change", () => {
  const g = goals.find((x) => x.name === startFrom.value);
  if (g || startFrom.value === "empty") open(g ? g.cells : [], g ? { code: codeOf(g), title: titleOf(g) } : undefined);
  startFrom.value = "";
});

// ------------------------------------------------------------------ start
window.kuedroBuild = {
  cells, code: () => check.code, check: () => check.state,
  printed: () => [...cubes.values()].filter(({ group }) => group.getObjectByName("print")).length,
  load: (list) => open(list),
  reshape: (list) => change(() => setCells(centred(list))),
  floorAt: (x, z) => stage.toScreen(toWorld([x, 0, z]).setY(0)),
  faceAt: (c, d) => stage.toScreen(toWorld(c).add(new THREE.Vector3(d[0], d[1], d[2]).multiplyScalar(S * 0.47))),
};
/** The code of the figure the page opens with. */
let opensWith = "";
{
  const q = new URLSearchParams(location.search), asked = q.get("goal");
  const linked = asked && isCustomName(asked) ? decodeFigure(codeOfName(asked)) : null;
  const first = linked ? { cells: linked, title: cleanTitle(q.get("title")), typed: false, print: printFor(codeOfName(asked!), asked!, location.search), editing: null } : loadDraft();
  editing = first.editing;
  setTitle(first.title, encodeFigure(first.cells), first.typed);
  printBox.set(first.print);
  setCells(centred(first.cells).slice(0, CUBES));
  setMode("add");
  changed();
  opensWith = linked ? codeOfName(asked!) : check.code;
  recognise(opensWith);
  showState();
}
try {
  goals = (await (await fetch(new URL("../data/goals.json", import.meta.url))).json()) as Goal[];
  const game = group("Figure del gioco (goals)");
  for (const g of goals) option(g.name, GOAL_NAMES[g.name] || g.name, game);
  recognise(opensWith);
  followTitle();
  saveDraft();
  showState();
} catch { /* only the empty floor */ }
await sendUnsent();
await loadCreated();
recognise(opensWith);
followTitle();
if (!printBox.code() && knownPrint(figureCode())) { printBox.set(knownPrint(figureCode())); showPrint(); }
showState();
void labelOptions();
