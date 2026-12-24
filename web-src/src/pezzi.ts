// Kuedro: the pieces in 3D, one at a time or all together: the 12 pieces and the 16 forms of the jolly
// (js/level-data.js, from the Unity scene). URL: pezzi.html?piece=X, ?piece=jolly-L3D1, ?piece=tutti.
import "./webgl-check.js"; // first: stops here with a message if there is no WebGL
import { LEVEL } from "./level-data.js";
import { createStage, colorChoice, embedPanel, syncUrl, lookOptions, S } from "./view3d.js";
import { $ } from "./dom.js";
import type { Cell, RGB } from "./game.js";
import type { Group, MeshStandardMaterial, Object3D } from "../vendor/three.module.min.js";

/** A piece or a form of the jolly that the page can show. */
interface Item { id: string; label: string; kind: "pezzo" | "jolly"; color: RGB; cells: Cell[] }
/** A piece on the stage. */
interface Shown { item: Item; group: Group; mat: MeshStandardMaterial }

/** For the tests: what is shown, and where. */
declare global {
  interface Window {
    kuedroPieces: {
      shown: { current: string; pieces: string[]; cubes: number } | null;
      show: (id: string) => void;
      items: string[];
      logos: () => string[];
      at: (id: string) => { x: number; y: number } | null;
    };
  }
}
const params = new URLSearchParams(location.search);

const JOLLY_FORMS = LEVEL.jollyForms ?? [];
const ITEMS: Item[] = [
  ...LEVEL.pieces.map((p): Item => ({ id: p.name, label: p.pretty ?? p.name, kind: "pezzo", color: p.color, cells: p.cells })),
  ...JOLLY_FORMS.map((f): Item => ({ id: "jolly-" + f.name, label: f.name, kind: "jolly", color: f.color, cells: f.cells })),
];
const ALL = "tutti";

const stage = createStage($<HTMLCanvasElement>("view"), { onViewChange: () => sync() });
const { THREE, view, render } = stage;
const shelf = new THREE.Group();
stage.scene.add(shelf);
let mono: RGB | null = null; // one colour for every piece, or null for their own (colorChoice below)
let shown: Shown[] = [];
let current: string | null = null;

const extent = (cells: Cell[]) => {
  const lo = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...cells.map((c) => c[i])));
  return { lo, hi, size: hi.map((h, i) => h - lo[i] + 1) };
};
/** A piece with the middle of its box over (x, z) and its lowest cubes on the floor. */
function place(item: Item, x: number, z: number, seed: number) {
  const { lo, hi } = extent(item.cells);
  const { group, mat } = stage.piece(item.cells, mono || item.color, seed, item.kind === "pezzo" && item.id === "O"); // the logo, as on the real set
  group.position.set(x - (lo[0] + hi[0]) / 2 * S, (-lo[1] + 0.5) * S, z - (lo[2] + hi[2]) / 2 * S);
  group.userData.item = item;
  shelf.add(group);
  shown.push({ item, group, mat });
}

function show(id: string | null) {
  stage.dispose(shown.map((s) => s.group));
  shelf.clear();
  shown = [];
  current = id === ALL || ITEMS.some((it) => it.id === id) ? id : ITEMS[0].id;
  if (current === ALL) {
    // the pieces in two rows, the jolly's forms in two rows behind them, a gap between the groups
    const step = 6 * S, rows = [ITEMS.slice(0, 6), ITEMS.slice(6, 12), ITEMS.slice(12, 20), ITEMS.slice(20)];
    rows.forEach((row, r) => row.forEach((it, i) => place(it, (i - (row.length - 1) / 2) * step, (r - 1.5) * step + (r >= 2 ? step * 0.5 : -step * 0.5), r * 8 + i + 1)));
    stage.frame(3.3 * step, S);
    $("info").textContent = `Tutti i pezzi: ${LEVEL.pieces.length} pezzi e le ${JOLLY_FORMS.length} forme del jolly. Tocca un pezzo per vederlo da solo.`;
  } else {
    const it = ITEMS.find((x) => x.id === current)!;
    place(it, 0, 0, ITEMS.indexOf(it) + 1);
    const { size } = extent(it.cells);
    stage.frame(Math.hypot(...size.map((n) => Math.max(n, 2) * S)) * 0.65, size[1] * S / 2);
    const what = it.kind === "jolly" ? `Jolly, forma ${it.label}` : `Pezzo ${it.label}`;
    $("info").textContent = `${what}: ${it.cells.length} cubetti, ingombro ${size[0]} × ${size[2]} × ${size[1]} (l'ultimo è l'altezza).`;
  }
  for (const b of document.querySelectorAll<HTMLElement>("[data-item]")) b.classList.toggle("sel", b.dataset.item === current);
  sync();
  window.kuedroPieces.shown = { current: current!, pieces: shown.map((s) => s.item.id), cubes: shown.reduce((n, s) => n + s.item.cells.length, 0) };
  render();
}

function swatch(c: RGB) {
  const i = document.createElement("i");
  i.style.background = `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;
  return i;
}
function buttons() {
  for (const box of [$("pieces"), $("jolly")]) box.querySelectorAll("button").forEach((b) => b.remove());
  for (const it of ITEMS) {
    const b = document.createElement("button");
    b.className = "chip" + (it.id === current ? " sel" : "");
    b.dataset.item = it.id;
    b.title = it.kind === "jolly" ? `Forma ${it.label} del jolly` : `Pezzo ${it.label}`;
    b.append(swatch(mono || it.color), it.label);
    b.addEventListener("click", () => show(it.id));
    (it.kind === "jolly" ? $("jolly") : $("pieces")).append(b);
  }
}
$("all").dataset.item = ALL;
$("all").addEventListener("click", () => show(ALL));

// a tap on a piece of the whole set (not a drag) shows it alone
let down: { x: number; y: number } | null = null;
$("view").addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
$("view").addEventListener("pointerup", (e) => {
  if (!down || current !== ALL || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
  let o: Object3D | null = stage.pick(e.clientX, e.clientY, shelf.children);
  while (o && !o.userData.item) o = o.parent;
  if (o) show(o.userData.item.id);
});

$("spin").addEventListener("click", () => { stage.setSpin(!view.spin); $("spin").classList.toggle("on", view.spin); });
$("spin").classList.toggle("on", view.spin);
$("inertiaBtn").addEventListener("click", () => { stage.setInertia(!stage.hasInertia()); $("inertiaBtn").classList.toggle("on", stage.hasInertia()); });
$("inertiaBtn").classList.toggle("on", stage.hasInertia());
lookOptions(stage, { picker: $<HTMLInputElement>("bgPick"), clear: $("clearBtn"), shadows: $("shadowsBtn"), gap: $<HTMLInputElement>("gapRange"), bevel: $<HTMLInputElement>("bevelRange"), round: $("roundBtn"), light: $<HTMLInputElement>("lightRange"), lightPick: $<HTMLInputElement>("lightPick"), rebuild: () => show(current) });
$("reset").addEventListener("click", stage.resetView);
const monoNow = colorChoice($("colors"), $<HTMLInputElement>("colorPick"), (one) => {
  mono = one;
  for (const s of shown) { const c = mono || s.item.color; s.mat.color.setRGB(c[0], c[1], c[2]); s.mat.emissive.setRGB(c[0], c[1], c[2]); }
  buttons();
  render();
  sync();
});
mono = monoNow();
const embed = embedPanel($("embedBtn"), () => syncUrl({ piece: current }, stage, monoNow), stage);
function sync() { if (current) { syncUrl({ piece: current }, stage, monoNow); embed.refresh(); } }

window.kuedroPieces = {
  shown: null, show, items: ITEMS.map((it) => it.id),
  /** The pieces shown with the Kuedro logo engraved. */
  logos: () => shown.filter((s) => s.group.getObjectByName("logo")).map((s) => s.item.id),
  /** Where a shown piece is on the page (the middle of its first cube), for the tests. */
  at: (id: string) => {
    const s = shown.find((x) => x.item.id === id);
    if (!s) return null;
    const c = s.item.cells[0];
    return stage.toScreen(s.group.localToWorld(new THREE.Vector3(c[0] * S, c[1] * S, c[2] * S)));
  },
};
const wanted = params.get("piece");
current = wanted === ALL || ITEMS.some((it) => it.id === wanted) ? wanted : ITEMS[0].id;
buttons();
show(current);
