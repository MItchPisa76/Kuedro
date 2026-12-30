// «Soluzione da giocare».
import * as THREE from "../../vendor/three.module.min.js";
import { challengeFrom, inDatabase, type Piece, type Solution, type Step } from "../game.js";
import { $, find } from "../dom.js";
import { countText, solutionsWord } from "../solution-counts.js";
import { ownSolutions, searchStatus, statusText, type SearchStatus } from "../solutions-search.js";
import { encodeFigure } from "../figures.js";
import { pieceEdges } from "../material.js";
import { findSolution } from "../solver.js";
import { t } from "./language.js";
import { LOOK } from "./looks.js";
import { ADMIN, settings, store } from "./settings.js";
import { S, game, goal, goalLabel, level, lockedPieces, ownGoal, pieceLabel, shortLabel } from "./current-game.js";
import { toast } from "./ui.js";
import { pieceGap, pieceGeometry, pieceMaterial } from "./piece-look.js";
import { facePrint } from "./figure-print.js";
import { viewOf } from "./views.js";
import { select, setJollyPanel, trayCards } from "./selection.js";
import { counts, fmt, setGoalPanel, showTotals, syncMenu } from "./goal-menu.js";
import { flyAll, layStart } from "./restart.js";
import { state } from "./state.js";
import { later, provide } from "./links.js";

// challenge: a solution of the database already laid but for a few pieces. After a figure is
// chosen a dialog shows it first: which solution (its number in the database), how many pieces laid.
export const challenge = {
  // pieces laid at the start (the rest to find); older versions kept the pieces missing
  placed: Math.max(0, Math.min(game.pieces.length, store.get("kuedro.challenge.placed") != null ? Number(store.get("kuedro.challenge.placed"))
    : game.pieces.length - (Number(store.get("kuedro.challenge.missing")) || 4))),
  jollyOnly: store.get("kuedro.challenge.jolly") !== "0",
  on: false, last: -1, busy: false, where: "",
  /** the jolly's form in the solution being played */
  jollyForm: null as number | null,
  locked: lockedPieces, // the pieces laid at the start: they stay where they are
  get missing() { return game.pieces.length - this.placed; },
};
/** The dialog: the solution to play (rows of the database or the saved ones), the pieces laid and the ones to find. */
interface Preview {
  /** the solution shown: its index (0-based), how many there are, where they come from ("db", "saved", "" not asked) */
  index: number;
  total: number;
  source: "" | "db" | "saved";
  sol: Solution | null;
  /** every piece of the solution as a step, and the jolly's form in it */
  steps: Step[] | null;
  jollyForm: number | null;
  /** the order the pieces are laid in: the first «placed» are on the board */
  order: number[];
  seq: number;
  busy: boolean;
  error: string;
  group: THREE.Group;
  radius: number;
  drag: { x: number; y: number } | null;
  yaw: number;
  pitch: number;
  mats: Map<string, THREE.MeshStandardMaterial>;
}
export const preview: Preview = {
  index: -1, total: 0, source: "", sol: null, steps: null, jollyForm: null, order: [], seq: 0, busy: false, error: "",
  group: new THREE.Group(), radius: 1, drag: null, yaw: 0, pitch: game.dims[1] === 1 ? 0.95 : 0.45, mats: new Map(),
};
// the order in which the pieces are laid: the first «placed» of it are on the board, the others to find
function shuffleOrder() {
  const o = game.pieces.map((_, i) => i);
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  // the jolly is always the last piece laid: on the board only with all 13
  const jolly = game.jolly;
  preview.order = jolly ? [...o.filter((i) => i !== jolly.index), jolly.index] : o;
}
shuffleOrder();
export const laidSet = () => new Set(preview.order.slice(0, challenge.placed));
export function challengeUi() {
  const known = goal && counts.known(goal);
  const n = known?.total ? fmt(known.total) : "";
  $("chInfo").textContent = goal?.custom ? t("Sfida: una soluzione già avviata, con dei pezzi da trovare")
    : ownGoal ? (n ? t("Sfida: una delle {n} soluzioni, già avviata, con dei pezzi da trovare", { n }) : t("Sfida: una delle soluzioni, già avviata, con dei pezzi da trovare"))
    : n ? t("Sfida: una delle {n} soluzioni del database, già avviata, con dei pezzi da trovare", { n }) : t("Sfida: una delle soluzioni del database, già avviata, con dei pezzi da trovare");
  $("pvCount").textContent = String(challenge.placed);
  $<HTMLButtonElement>("pvLess").disabled = challenge.placed <= 0;
  $<HTMLButtonElement>("pvMore").disabled = challenge.placed >= game.pieces.length;
  $<HTMLButtonElement>("pvJolly").classList.toggle("btn--on", challenge.jollyOnly);
  $<HTMLButtonElement>("pvJolly").classList.toggle("hidden", !game.jolly);
  const ok = !!preview.steps && !preview.busy;
  $<HTMLButtonElement>("pvPlay").disabled = !ok;
  for (const id of ["pvPrev", "pvNext", "pvRandom"]) $<HTMLButtonElement>(id).disabled = preview.busy || preview.total < 2;
  $<HTMLInputElement>("pvIndex").disabled = preview.busy || preview.total < 2;
  if (document.activeElement !== $<HTMLInputElement>("pvIndex")) $<HTMLInputElement>("pvIndex").value = preview.index >= 0 ? String(preview.index + 1) : "";
  $<HTMLInputElement>("pvIndex").max = String(Math.max(1, preview.total));
  const of = { n: fmt(preview.total) };
  $("pvTotal").textContent = !preview.total ? "" : preview.source !== "saved" ? t("di {n} nel database", of) : ownGoal ? t("di {n}", of) : t("di {n} salvate", of);
  const missing = game.pieces.filter((_, i) => !laidSet().has(i));
  $("pvSource").textContent = !known ? "" : preview.busy && !known.answered ? t("Soluzioni esistenti: chiedo al database…") : countText(known);
  $("pvSearch").textContent = searchDoneText();
  $("pvInfo").textContent = preview.busy ? (ownGoal ? t("Cerco una soluzione…") : t("Chiedo al database…")) : preview.error
    || (preview.source === "saved" && !ownGoal ? (known?.answered ? t("Non è nel database: una delle soluzioni salvate con il gioco.") : t("Database non raggiungibile: una delle soluzioni salvate con il gioco.")) + " " : "")
    + (missing.length === game.pieces.length ? t("Nessun pezzo già messo: tutti da trovare, l'aiuto segue questa soluzione.")
      : !missing.length ? t("Tutti i 13 pezzi già messi: la figura completa, da guardare.")
      : t("Da trovare (in trasparenza): {pieces}.", { pieces: missing.map(shortLabel).join(", ") }));
  $("pvGoal").textContent = goalLabel(goal);
  // the jolly of this solution: its form, by name and as a picture
  const jolly = game.jolly;
  const jf = jolly?.forms && preview.jollyForm != null && !preview.busy ? jolly.forms[preview.jollyForm] : null;
  $("pvJollyRow").classList.toggle("hidden", !jf);
  if (jf && jolly?.forms && preview.jollyForm != null) {
    find($("pvJollyCard"), ".card__label").textContent = jf.name;
    const values = { form: jf.name, i: game.jollyChoice.indexOf(preview.jollyForm) + 1, n: game.jollyChoice.length };
    $("pvJollyInfo").textContent = laidSet().has(jolly.index) ? t("Jolly usato: forma {form} ({i} di {n}), già messo, in giallo.", values) : t("Jolly usato: forma {form} ({i} di {n}), da trovare.", values);
  }
}
// whether every solution of the figure was looked for: a setting for the players, always shown in the admin version
const showsSearchDone = () => ADMIN || settings.searchDone;
let searchDone: SearchStatus | null = null; // null: not asked yet
function searchDoneText(): string {
  if (!goal || !showsSearchDone()) return "";
  if (!searchDone) return t("Ricerca: chiedo al server…");
  // the file holds every solution of the game's own figures
  if (goal.layouts && counts.known(goal).origin === "file") return statusText({ is: "done" });
  // the search of build.html has its own solutions, apart from the Unity game's table: its number is told too
  const found = inDatabase(goal) && "server" in searchDone && searchDone.server ? " · " + t("{solutions} trovate da «Crea una figura»", { solutions: solutionsWord(ownSolutions(searchDone.server)) }) : "";
  return statusText(searchDone) + found;
}
/** Asked each time the dialog opens: the search may go on elsewhere. */
export async function updateSearchDone() {
  challengeUi();
  if (!goal || !showsSearchDone() || !previewOpen()) return;
  searchDone = await searchStatus(encodeFigure(goal.cells));
  challengeUi();
}
const pieceSolCells = (sol: Solution | null, p: Piece) => sol && sol[p.isJolly ? "J" : p.name];
function previewMaterial(p: Piece) {
  // the jolly always in its yellow, to tell it apart
  const c = p.isJolly ? p.color : state.mono || p.color;
  const k = c.join();
  if (!preview.mats.has(k)) preview.mats.set(k, pieceMaterial(c));
  return preview.mats.get(k)!;
}
const previewGhost = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false });
const previewLine = new THREE.LineBasicMaterial({ color: 0x2a241a, transparent: true, opacity: 0.6 });
/** The pieces of the solution in the dialog: the ones laid in their colour, the ones to find as a ghost. */
export function buildPreview() {
  const g = preview.group;
  for (const o of [...g.children]) { o.traverse((m) => (m as THREE.Mesh).geometry?.dispose()); g.remove(o); }
  if (!preview.sol) return;
  const laid = laidSet();
  const inner = new THREE.Group();
  game.pieces.forEach((p, i) => {
    const cells = pieceSolCells(preview.sol, p);
    if (!cells) return;
    if (laid.has(i)) {
      const mesh = new THREE.Mesh(pieceGeometry(cells, [0, 0, 0], pieceGap("start"), i + 1), previewMaterial(p));
      if (facePrint && settings.facePrint) for (const m of facePrint.on(cells, [0, 0, 0], S, pieceGap("start"))) mesh.add(m);
      inner.add(mesh);
    }
    else {
      inner.add(new THREE.Mesh(pieceGeometry(cells, [0, 0, 0], LOOK.gap * S * 2), previewGhost));
      inner.add(new THREE.LineSegments(pieceEdges(cells, [0, 0, 0], S, LOOK.gap * S * 2), previewLine));
    }
  });
  const box = new THREE.Box3();
  for (const c of game.targetCells) box.expandByPoint(new THREE.Vector3(c[0], c[1], c[2]).multiplyScalar(S));
  box.expandByScalar(S / 2);
  inner.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-1);
  preview.radius = box.getSize(new THREE.Vector3()).length() / 2;
  g.add(inner);
}
for (const [id, d] of [["pvLess", -1], ["pvMore", 1]] as const)
  $(id).addEventListener("click", () => {
    challenge.placed = Math.max(0, Math.min(game.pieces.length, challenge.placed + d));
    store.set("kuedro.challenge.placed", String(challenge.placed));
    buildPreview(); challengeUi();
  });
$<HTMLButtonElement>("pvShuffle").addEventListener("click", () => { shuffleOrder(); buildPreview(); challengeUi(); });
$<HTMLButtonElement>("pvJolly").addEventListener("click", () => {
  challenge.jollyOnly = !challenge.jollyOnly;
  store.set("kuedro.challenge.jolly", challenge.jollyOnly ? "1" : "0");
  // in a challenge going on, at once
  if (challenge.on && game.jolly) game.jolly.allowed = challenge.jollyOnly && challenge.jollyForm != null ? new Set([challenge.jollyForm]) : null;
  state.countKey = "";
  challengeUi();
  later.refresh();
});
/** Back to a free game: every jolly form, the stored solution for the hints. */
export function endChallenge() {
  if (!challenge.on) return;
  challenge.on = false;
  challenge.locked.clear();
  if (game.jolly) game.jolly.allowed = null;
  game.goal = goal;
  state.countKey = "";
}
// The board's counts (section «solutions still possible»); the figures' totals are in `counts`.
export const dbCounts = new Map<string, number>(); // the database's answers to COUNT(*) queries, by SQL
/** The solutions of the Unity game's database for this figure (data/goals.json, from its cache). */
export const storedSolutions = (): (Solution | null)[] => (goal && (goal.stored || (goal.solution ? [goal.solution] : []))) || [];
/** Shows solution i of the figure in the dialog (null: one at random), from the database or the saved ones. */
async function loadPreview(i: number | null = null) {
  if (!goal) return;
  const seq = ++preview.seq;
  preview.busy = true; preview.error = ""; challengeUi();
  let sol: Solution | null = null, index = -1, total = 0, source: Preview["source"] = "db";
  if (preview.source !== "saved") {
    const known = await counts.count(goal);
    if (seq !== preview.seq) return;
    showTotals();
    if (known.origin === "database") {
      total = known.total;
      index = i == null ? Math.floor(Math.random() * total) : ((Math.floor(i) % total) + total) % total;
      sol = await counts.solution(goal, index);
    }
  }
  if (seq !== preview.seq) return;
  if (!sol) {
    // a player's figure from a link comes without a solution: one is looked for here
    if (goal.custom && !goal.solution) {
      const r = await findSolution(level, goal.cells).result;
      if (seq !== preview.seq) return;
      if (r.state === "found") goal.solution = r.solution;
    }
    // the server not reached: the solutions saved from the database with the game
    const all = storedSolutions();
    source = "saved"; total = all.length;
    if (total) {
      index = i == null ? Math.floor(Math.random() * total) : ((Math.floor(i) % total) + total) % total;
      if (i == null && total > 1 && index === preview.index) index = (index + 1) % total;
      sol = all[index];
    }
  }
  preview.busy = false;
  const c = sol && challengeFrom(game, sol, 0);
  Object.assign(preview, { sol: c ? sol : null, index, total, source, steps: c ? c.placed : null, jollyForm: c ? c.jollyForm : null });
  if (!total) preview.error = goal.custom ? t("Non ho trovato una soluzione di questa figura: si può giocare libera.") : t("Il database non risponde e non ci sono soluzioni salvate di questa figura.");
  else if (!c) preview.error = t("Questa soluzione del database non si adatta ai pezzi.");
  buildPreview();
  showTotals();
}
export function setPreview(open: boolean) {
  if (open) {
    setGoalPanel(false); setJollyPanel(false); $("settingsPanel").classList.add("hidden"); $("photoPanel").classList.add("hidden"); select(null);
    // asked again each time it opens: the database may have answered since, or hold more
    if (preview.source !== "db") { preview.source = ""; preview.total = 0; }
    if (!preview.sol || preview.source !== "db") loadPreview(preview.sol ? preview.index : null);
  }
  $("previewPanel").classList.toggle("hidden", !open);
  syncMenu();
  find(document, ".cambar").classList.toggle("hidden", open);
  document.body.classList.toggle("previewing", open); // the count chip would sit on the dialog
  updateSearchDone();
}
export const previewOpen = () => !$("previewPanel").classList.contains("hidden");
$<HTMLButtonElement>("pvPrev").addEventListener("click", () => loadPreview(preview.index - 1));
$<HTMLButtonElement>("pvNext").addEventListener("click", () => loadPreview(preview.index + 1));
$<HTMLButtonElement>("pvRandom").addEventListener("click", () => loadPreview(null));
$<HTMLInputElement>("pvIndex").addEventListener("change", () => {
  const n = Math.round(Number($<HTMLInputElement>("pvIndex").value));
  if (!(n >= 1)) { challengeUi(); return; }
  loadPreview(Math.min(n, preview.total) - 1);
});
$<HTMLInputElement>("pvIndex").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") $<HTMLInputElement>("pvIndex").blur(); });
$<HTMLButtonElement>("pvClose").addEventListener("click", () => setPreview(false));
$<HTMLButtonElement>("pvBack").addEventListener("click", () => { setPreview(false); setGoalPanel(true); });
$<HTMLButtonElement>("chStart").addEventListener("click", () => setPreview(true));
// turn the figure in the dialog by dragging it
$("pvView").addEventListener("pointerdown", (e) => { preview.drag = { x: e.clientX, y: e.clientY }; $("pvView").setPointerCapture(e.pointerId); });
$("pvView").addEventListener("pointermove", (e) => {
  if (!preview.drag) return;
  preview.yaw += (e.clientX - preview.drag.x) * 0.012;
  preview.pitch = Math.max(-1.4, Math.min(1.4, preview.pitch + (e.clientY - preview.drag.y) * 0.012));
  preview.drag = { x: e.clientX, y: e.clientY };
});
for (const ev of ["pointerup", "pointercancel"]) $("pvView").addEventListener(ev, () => (preview.drag = null));
/** A solution ready to be played: every piece as a step, the jolly's form in it, and where it comes from ("found": looked for here). */
export interface Playable {
  sol: Solution;
  steps: Step[];
  jollyForm: number | null;
  index: number;
  total: number;
  source: Preview["source"] | "found";
}
/** Where a solution comes from, as the player is told. */
function whereText({ index, total, source }: Playable): string {
  const which = { i: fmt(index + 1), n: fmt(total) };
  return source === "db" ? t("soluzione n. {i} di {n} del database", which)
    : goal?.custom ? t("una soluzione della tua figura")
    : source === "found" ? t("una soluzione trovata sul momento")
    : ownGoal ? t("soluzione n. {i} di {n}", which)
    : total > 1 ? t("database non raggiungibile: soluzione salvata {i} di {n}", which) : t("database non raggiungibile: soluzione salvata");
}
/** Starts a challenge on this solution, with the pieces of `laid` already in place. */
export function playSolution(play: Playable, laid: Set<Piece>) {
  if (!goal) return;
  const placed = play.steps.filter((s) => laid.has(s.piece));
  const missing = play.steps.filter((s) => !laid.has(s.piece)).map((s) => s.piece);
  const where = whereText(play);
  endChallenge();
  game.goal = { ...goal, solution: play.sol }; // the hints follow this solution
  challenge.on = true;
  challenge.where = where;
  challenge.last = play.index;
  challenge.jollyForm = play.jollyForm;
  if (game.jolly) {
    game.jolly.allowed = challenge.jollyOnly && play.jollyForm != null ? new Set([play.jollyForm]) : null;
    // a jolly left in the tray starts in the form of the solution when only that one is allowed
    if (game.jolly.allowed && play.jollyForm != null && !laid.has(game.jolly)) { game.setJollyForm(play.jollyForm); viewOf(game.jolly).rebuild(); }
  }
  layStart(placed, true);
  flyAll(placed);
  state.countKey = "";
  const n = missing.length;
  // the tray at the first piece to find
  const card = trayCards.find((t) => t.piece === missing[0]);
  if (card) setTimeout(() => card.el.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }), 300);
  const left = n === 0 ? t("tutti i pezzi messi") : n === 1 ? t("manca 1 pezzo") : t("mancano {n} pezzi", { n });
  toast(t("Sfida ({where}): {left}.", { where, left: left + (n && n < game.pieces.length ? ` (${missing.map(pieceLabel).join(", ")})` : "") }), 5000);
}
/** «Gioca»: the solution of the dialog on the board, but for the pieces to find. */
function startChallenge() {
  const { sol, steps, jollyForm, index, total, source } = preview;
  if (!sol || !steps || preview.busy) return;
  playSolution({ sol, steps, jollyForm, index, total, source }, new Set([...laidSet()].map((i) => game.pieces[i])));
  setPreview(false);
}
$<HTMLButtonElement>("pvPlay").addEventListener("click", () => startChallenge());
challengeUi();

provide({ buildPreview, challengeUi, endChallenge, setPreview });
