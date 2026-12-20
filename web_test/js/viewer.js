// Kuedro: a solution of a target figure, chosen by figure (forma) and ID, shown in 3D.
// The ID is the Unity game's SolutionId: the position of the solution among the database's solutions
// of that figure (SELECT * FROM solutions WHERE goal='...' LIMIT id,1), 0 = the first.
// URL: viewer.html?goal=Cube4x4x4&id=123 (?db=URL another server, ?db=off only the saved solutions).
import * as THREE from "../vendor/three.module.min.js?v=1ad2127f24";
import { LEVEL } from "./level-data.js?v=1ad2127f24";
import { solutionFromRow, shapeKey } from "./game.js?v=1ad2127f24";
import { pieceGeometry, pieceEdges, beechTextures, woodMaterial } from "./material.js?v=1ad2127f24";

THREE.ColorManagement.enabled = false; // gamma workflow, like the game

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const GOAL_NAMES = {
  Square8x8: "Quadrato 8×8", Triangle: "Triangolo", Cube4x4x4: "Cubo 4×4×4",
  Pyramid2: "Piramide", Prism3D6x6x2: "Prisma 6×6×2", ThreeCubes: "Tre cubi",
};
const fmt = (n) => Number(n).toLocaleString("it-IT");
const S = 3, GAP = 0.03 * S; // cell size and groove, as in the game ("legno" look)
const RED = [0.88, 0.11, 0.16];

// ------------------------------------------------------------------ database (same API as the game)
const DB_URL = params.get("db") || "https://kuedro.myqnapcloud.com:3004";
async function dbQuery(sql) {
  if (DB_URL === "off") throw new Error("no database");
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(DB_URL + "/query?", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: btoa(sql) }), signal: ctl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    let t = (await r.text()).trim();
    if (t.startsWith('"')) t = t.slice(1, -1);
    try { return JSON.parse(atob(t)); } catch { return JSON.parse(t); }
  } finally { clearTimeout(timer); }
}
const counts = new Map(); // goal name -> solutions in the database
async function dbCount(goal) {
  if (counts.has(goal.name)) return counts.get(goal.name);
  const rows = await dbQuery(`SELECT COUNT(*) AS n FROM solutions WHERE goal='${goal.name.replace(/'/g, "''")}'`);
  const n = Array.isArray(rows) && rows[0] ? parseInt(Object.values(rows[0])[0], 10) : NaN;
  if (!(n >= 0)) throw new Error("bad count");
  counts.set(goal.name, n);
  return n;
}
/** Solution `id` of the goal: from the database, else from the solutions saved with the game. */
async function fetchSolution(goal, id) {
  if (goal.ids) {
    try {
      const total = await dbCount(goal);
      if (id >= total) return { error: `Il database ha ${fmt(total)} soluzioni di questa forma: ID da 0 a ${fmt(Math.max(0, total - 1))}.`, total };
      const rows = await dbQuery(`SELECT * FROM solutions WHERE goal='${goal.name.replace(/'/g, "''")}' LIMIT ${id},1`);
      const sol = Array.isArray(rows) && rows[0] ? solutionFromRow(goal, rows[0]) : null;
      if (sol) return { sol, total, where: "database" };
      return { error: "Il database ha risposto, ma questa riga non si legge.", total };
    } catch { /* not reached: the saved ones */ }
  }
  const saved = goal.stored || (goal.solution ? [goal.solution] : []);
  if (id < saved.length) return { sol: saved[id], total: null, where: "saved", saved: saved.length };
  return { error: `Database non raggiungibile: con il gioco ${saved.length === 1 ? "è salvata solo la soluzione con ID 0" : `sono salvate le soluzioni con ID da 0 a ${saved.length - 1}`}.`, total: null };
}

// ------------------------------------------------------------------ scene
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setClearColor(new THREE.Color(0.925, 0.878, 0.784), 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 2000);
scene.add(camera);
scene.add(new THREE.HemisphereLight(new THREE.Color(0.82, 0.82, 0.84), new THREE.Color(0.46, 0.42, 0.4), Math.PI));
const key = new THREE.DirectionalLight(0xffffff, Math.PI * 1.3);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0006;
key.shadow.normalBias = 0.04;
key.shadow.radius = 5;
camera.add(key); // follows the camera: the light always from the top right, behind
scene.add(key.target);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.3 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const { map, normalMap } = beechTextures();
const figure = new THREE.Group();
scene.add(figure);

let mono = params.get("color") === "rosso";
const pieceInfo = new Map([...LEVEL.pieces.map((p) => [p.name, p]), ["J", { name: "J", pretty: "Jolly", color: [0.9, 0.88, 0.29] }]]);
const jollyByShape = new Map(LEVEL.jollyForms.map((f) => [shapeKey(f.cells), f]));
let shown = []; // {name, label, color, group, home (THREE.Vector3), dir (explode direction), visible}
let radius = 20;

function clearFigure() {
  for (const p of shown) p.group.traverse((o) => { o.geometry?.dispose(); if (o.material && o.material !== edgeMat) o.material.dispose(); });
  figure.clear();
  shown = [];
}
const edgeMat = new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.25 });

function showSolution(sol) {
  clearFigure();
  const all = Object.values(sol).flat();
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((c) => c[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((c) => c[i])));
  const mid = lo.map((l, i) => (l + hi[i]) / 2);
  radius = Math.hypot(...hi.map((h, i) => (h - lo[i] + 1) * S)) / 2;
  const order = [...pieceInfo.keys()];
  const names = Object.keys(sol).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  names.forEach((name, i) => {
    const cells = sol[name];
    const info = pieceInfo.get(name) || { name, pretty: name, color: [0.6, 0.6, 0.6] };
    const jf = name === "J" ? jollyByShape.get(shapeKey(cells)) : null;
    const color = jf ? jf.color : info.color;
    const label = jf ? `Jolly ${jf.name}` : info.pretty;
    const mat = woodMaterial({ color: mono || color, map, normalMap, normalScale: 0.2, roughness: 0.42, bevel: 0.14, cavity: 0.32 });
    const mesh = new THREE.Mesh(pieceGeometry(cells, [0, 0, 0], S, GAP, i + 1), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    const edges = new THREE.LineSegments(pieceEdges(cells, [0, 0, 0], S, GAP), edgeMat);
    const group = new THREE.Group();
    group.add(mesh, edges);
    // cells -> world: the figure centred on the origin, standing on the floor (y = 0)
    const home = new THREE.Vector3(-mid[0] * S, (-lo[1] + 0.5) * S, -mid[2] * S);
    const c = [0, 1, 2].map((k) => cells.reduce((s, q) => s + q[k], 0) / cells.length - mid[k]);
    const dir = new THREE.Vector3(...c).multiplyScalar(S); // from the figure's centre to the piece's
    group.position.copy(home);
    group.userData.piece = name;
    figure.add(group);
    shown.push({ name, label, color, mat, group, home, dir, visible: true });
  });
  floor.position.y = -0.02;
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -radius * 3; sc.right = sc.top = radius * 3;
  sc.near = radius; sc.far = radius * 10;
  key.position.set(0.55, 0.75, -0.35).setLength(radius * 4);
  sc.updateProjectionMatrix();
  applyExplode();
  pieceChips();
  view.target.set(0, (hi[1] - lo[1] + 1) * S / 2, 0);
  render();
}

const explodeK = () => $("explode").value / 100 * 1.2;
function applyExplode() {
  const k = explodeK();
  for (const p of shown) p.group.position.copy(p.home).addScaledVector(p.dir, k);
  // pieces pushed down would sink in the floor: the whole figure goes up instead
  const top = Math.max(0, ...shown.map((p) => -p.dir.y * k));
  for (const p of shown) p.group.position.y += top;
  render();
}

function pieceChips() {
  const box = $("pieces");
  box.textContent = "";
  for (const p of shown) {
    const b = document.createElement("button");
    b.className = "chip" + (p.visible ? "" : " off");
    b.title = "Nascondi o mostra il pezzo";
    b.dataset.piece = p.name;
    const sw = document.createElement("i");
    const c = mono || p.color;
    sw.style.background = `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;
    b.append(sw, p.label);
    b.addEventListener("click", () => {
      p.visible = !p.visible;
      p.group.visible = p.visible;
      b.classList.toggle("off", !p.visible);
      render();
    });
    box.append(b);
  }
}

// ------------------------------------------------------------------ orbit view (drag, wheel, pinch)
const view = { yaw: -0.6, pitch: 0.55, dist: 1, target: new THREE.Vector3(), spin: false };
const resetView = () => { view.yaw = -0.6; view.pitch = 0.55; view.dist = 1; render(); };
const pointers = new Map();
let pinch = 0;
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
});
canvas.addEventListener("pointermove", (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  if (pointers.size === 1) {
    view.yaw -= (e.clientX - p.x) * 0.008;
    view.pitch = Math.min(1.5, Math.max(-1.5, view.pitch + (e.clientY - p.y) * 0.008));
  }
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch > 0) zoom(pinch / d);
    pinch = d;
  }
  render();
});
const up = (e) => { pointers.delete(e.pointerId); pinch = 0; };
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", up);
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
function zoom(f) { view.dist = Math.min(4, Math.max(0.35, view.dist * f)); render(); }
window.addEventListener("keydown", (e) => {
  if (e.target.closest("input, select")) return;
  const step = 0.12;
  if (e.key === "ArrowLeft") view.yaw += step;
  else if (e.key === "ArrowRight") view.yaw -= step;
  else if (e.key === "ArrowUp") view.pitch = Math.min(1.5, view.pitch + step);
  else if (e.key === "ArrowDown") view.pitch = Math.max(-1.5, view.pitch - step);
  else if (e.key === "+" || e.key === "=") zoom(0.9);
  else if (e.key === "-") zoom(1.1);
  else return;
  render();
});

function placeCamera() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  camera.aspect = w / h;
  // far enough to see the whole figure, whatever the window's shape
  const fit = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2) * Math.min(1, camera.aspect)) * 1.15;
  const d = fit * view.dist * (1 + explodeK() * 0.9); // an exploded figure is larger
  camera.position.set(
    view.target.x + d * Math.cos(view.pitch) * Math.sin(view.yaw),
    view.target.y + d * Math.sin(view.pitch),
    view.target.z + d * Math.cos(view.pitch) * Math.cos(view.yaw));
  camera.lookAt(view.target);
  camera.near = Math.max(0.1, d - radius * 4);
  camera.far = d + radius * 20;
  camera.updateProjectionMatrix();
  key.target.position.copy(view.target);
  floor.visible = camera.position.y > 0; // from below the floor would hide nothing but its shadow
}

let queued = false, last = 0;
function render() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(draw);
}
function draw(now) {
  queued = false;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
  if (view.spin) {
    view.yaw += Math.min(0.05, (now - (last || now)) / 1000) * 0.5;
    last = now;
    render();
  } else last = 0;
  placeCamera();
  renderer.render(scene, camera);
}
window.addEventListener("resize", render);

// ------------------------------------------------------------------ UI
const status = (text, err = false) => { $("status").textContent = text; $("status").classList.toggle("err", err); };
let goals = [];
const goalOf = () => goals.find((g) => g.name === $("goal").value);
const readId = () => Math.max(0, Math.floor(Number($("solId").value) || 0));
let seq = 0;

async function load() {
  const goal = goalOf();
  if (!goal) return;
  const id = readId();
  $("solId").value = id;
  const mine = ++seq;
  status(`Cerco la soluzione ${fmt(id)} di ${GOAL_NAMES[goal.name] || goal.name}…`);
  const q = new URLSearchParams(location.search);
  q.set("goal", goal.name); q.set("id", id);
  history.replaceState(null, "", "?" + q);
  const got = await fetchSolution(goal, id);
  if (mine !== seq) return; // a newer request came meanwhile
  if (got.total != null) $("solId").max = Math.max(0, got.total - 1);
  if (got.error) { status(got.error, true); return; }
  showSolution(got.sol);
  const label = GOAL_NAMES[goal.name] || goal.name;
  status(got.where === "database"
    ? `${label}, soluzione ID ${fmt(id)} di ${fmt(got.total)} nel database.`
    : `${label}, soluzione ID ${fmt(id)} (database non raggiungibile: soluzione salvata con il gioco).`);
  window.kuedroViewer.loaded = { goal: goal.name, id, where: got.where, pieces: shown.map((p) => p.name), cells: shown.reduce((s, p) => s + got.sol[p.name].length, 0) };
}

$("show").addEventListener("click", load);
$("solId").addEventListener("keydown", (e) => { if (e.key === "Enter") load(); });
$("goal").addEventListener("change", () => { $("solId").value = 0; $("solId").removeAttribute("max"); load(); });
$("prev").addEventListener("click", () => { $("solId").value = Math.max(0, readId() - 1); load(); });
$("next").addEventListener("click", () => { const m = Number($("solId").max) || Infinity; $("solId").value = Math.min(m, readId() + 1); load(); });
$("random").addEventListener("click", async () => {
  const goal = goalOf();
  let n = counts.get(goal.name);
  if (n == null) { try { n = await dbCount(goal); } catch { n = (goal.stored || [goal.solution]).length; } }
  $("solId").value = Math.floor(Math.random() * Math.max(1, n));
  load();
});
$("explode").addEventListener("input", applyExplode);
$("spin").addEventListener("click", () => { view.spin = !view.spin; $("spin").classList.toggle("on", view.spin); render(); });
$("reset").addEventListener("click", resetView);
$("colors").addEventListener("click", () => {
  mono = mono ? null : RED;
  $("colors").classList.toggle("on", !mono);
  for (const p of shown) { const c = mono || p.color; p.mat.color.setRGB(...c); p.mat.emissive.setRGB(...c); }
  pieceChips();
  render();
});
$("colors").classList.toggle("on", !mono);

window.kuedroViewer = { loaded: null, view, explode: (v) => { $("explode").value = v; applyExplode(); } };

try {
  goals = (await (await fetch("data/goals.json?v=1ad2127f24")).json()).filter((g) => g && Array.isArray(g.cells));
} catch { goals = []; }
if (!goals.length) status("Le forme non si caricano (data/goals.json).", true);
for (const g of goals) {
  const o = document.createElement("option");
  o.value = g.name;
  o.textContent = GOAL_NAMES[g.name] || g.name;
  $("goal").append(o);
}
const wanted = params.get("goal");
$("goal").value = goals.some((g) => g.name === wanted) ? wanted : goals.some((g) => g.name === "Cube4x4x4") ? "Cube4x4x4" : goals[0]?.name;
$("solId").value = Math.max(0, Math.floor(Number(params.get("id")) || 0));
render();
if (goals.length) load();
