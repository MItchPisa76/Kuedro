// A small 3D stage for the viewers (viewer.html, pezzi.html): the game's wooden pieces on a floor
// with a soft shadow, a camera that orbits around them (drag, wheel, pinch, arrow keys), drawn only
// when something changes.
import * as THREE from "../vendor/three.module.min.js";
import { pieceGeometry, pieceEdges, beechTextures, woodMaterial, parseColor, colorHex, logoDecals, logoLoaded, shadowFloor } from "./material.js";
import { LIGHT, WHITE, lightLevel, lightColor, lighting } from "./light.js";
import type { Cell, RGB } from "./game.js";

/** A mesh's material (three.js allows a list; the viewers use one). */
const materialOf = (o: THREE.Object3D) => (o as THREE.Mesh).material as THREE.Material | undefined;

THREE.ColorManagement.enabled = false; // gamma workflow, like the game

export const S = 3, GAP = 0.03 * S; // cell size and groove, as in the game ("legno" look)
export const RED: RGB = [0.88, 0.11, 0.16]; // the red of the real set

/**
 * The stage on a canvas. Returns { THREE, scene, view, render, frame, piece, resetView }.
 * onLost: the browser took the graphics away (true), or gave them back: until then the canvas is empty.
 * inPage: a small box in a page that scrolls: the wheel, the keys and a finger up or down stay the page's.
 * extraZoom(): a factor on the camera distance (the solution viewer's explosion makes the figure larger).
 */
export function createStage(canvas: HTMLCanvasElement, { extraZoom = () => 1, onViewChange = () => {}, onLost, inPage = false }: { extraZoom?: () => number; onViewChange?: () => void; onLost?: (lost: boolean) => void; inPage?: boolean } = {}) {
  const q = new URLSearchParams(location.search);
  const num = (k: string, d: number) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
  // ?ui=0: only the 3D view, no panels (for a page put inside another one)
  if (["0", "no", "false"].includes(q.get("ui") ?? "")) document.body.classList.add("bare");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  // ?gap=0..100: the groove between the pieces, 50 = the game's (3% of a cell on each face), 0 = none
  // (the pieces touch, only thin outlines show them), 100 = twice the game's
  const GAP_DEFAULT = 50;
  let gap = Math.min(100, Math.max(0, Math.round(num("gap", GAP_DEFAULT))));
  // ?bevel=0..100: the rounded edges, 50 = the game's (14% of half a cell), 0 = sharp, 100 = twice the game's
  const BEVEL_DEFAULT = 50;
  let bevel = Math.min(100, Math.max(0, Math.round(num("bevel", BEVEL_DEFAULT))));
  // ?round=1: the round profile of the edges (as the game's «Smussatura tonda»)
  let round = ["1", "yes", "true"].includes(q.get("round") ?? "");
  // ?shadows=0: no shadows (on the floor and between the pieces)
  let shadows = !["0", "no", "false"].includes(q.get("shadows") ?? "");
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // ?bg=rrggbb the background, ?bg=none see-through (over the host page)
  const BG = "ece0c8";
  const bgAsked = parseColor(q.get("bg"));
  let bg = q.get("bg") === "none" ? "none" : bgAsked ? colorHex(bgAsked).slice(1) : BG;
  function applyBackground() {
    if (bg === "none") renderer.setClearColor(0x000000, 0);
    else { const c = parseColor(bg)!; renderer.setClearColor(new THREE.Color(c[0], c[1], c[2]), 1); }
    for (const el of [document.documentElement, document.body]) el.style.background = bg === "none" ? "transparent" : "#" + bg;
  }
  applyBackground();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 2000);
  scene.add(camera);
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.82, 0.82, 0.84), new THREE.Color(0.46, 0.42, 0.4), Math.PI);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, Math.PI * 1.3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  key.shadow.radius = 5;
  camera.add(key); // follows the camera: the light always from the top right, behind
  scene.add(key.target);
  // ?light=20..200 the intensity of the light in %, ?lightcolor=rrggbb its colour (as the game's «Luce»)
  const light = { level: lightLevel(q.get("light")), color: lightColor(q.get("lightcolor")) };
  const applyLight = lighting([hemi, key]);
  applyLight(light.level, light.color);
  const floor = shadowFloor(1000, -0.02, 0.3);
  scene.add(floor);

  const { map, normalMap } = beechTextures();
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.25 });
  const thinEdgeMat = new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.1 }); // only a hint of the pieces

  /** A wooden piece on these cells (cell coordinates, pivot at 0): { group, mat }; logo: the square piece's engraving. */
  function piece(cells: Cell[], color: RGB, seed = 0, logo = false): { group: THREE.Group; mat: THREE.MeshStandardMaterial } {
    // the rounding and the groove are independent: rounded pieces can touch (gap=0)
    const mat = woodMaterial({ color, map, normalMap, normalScale: 0.2, roughness: 0.42, bevel: 0.14 * (bevel / BEVEL_DEFAULT), cavity: 0.32, round });
    const g = GAP * gap / GAP_DEFAULT;
    const mesh = new THREE.Mesh(pieceGeometry(cells, [0, 0, 0], S, g, seed), mat);
    if (logo) {
      for (const d of logoDecals(cells, [0, 0, 0], S, g)) mesh.add(d);
      logoLoaded.then(render);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.add(mesh, new THREE.LineSegments(pieceEdges(cells, [0, 0, 0], S, g), gap ? edgeMat : thinEdgeMat));
    return { group, mat };
  }
  /** Frees the geometries and materials of these groups (the shared edge material stays). */
  function dispose(groups: THREE.Object3D[]) {
    for (const g of groups) g.traverse((o) => {
      (o as THREE.Mesh).geometry?.dispose();
      const m = materialOf(o);
      if (m && m !== edgeMat && m !== thinEdgeMat && !m.userData.shared) m.dispose();
    });
  }

  // ---------------------------------------------------------------- orbit view
  // ?yaw= and ?pitch= in degrees (around and above the figure), ?zoom= (1 = all in view, 2 = twice as near)
  const HOME = { yaw: -0.6, pitch: 0.55 };
  // ?zoommin= and ?zoommax= limit the zoom (as ?zoom=), ?zoomlock=1 keeps it fixed at ?zoom=
  const ZMIN = 0.25, ZMAX = 2.85;
  const zr = { min: ZMIN, max: ZMAX, lock: ["1", "si", "sì", "true"].includes(q.get("zoomlock") ?? "") };
  const setRange = (min: number | string, max: number | string) => {
    zr.min = Math.min(ZMAX, Math.max(ZMIN, Number(min) || ZMIN));
    zr.max = Math.min(ZMAX, Math.max(zr.min, Number(max) || ZMAX));
  };
  setRange(num("zoommin", ZMIN), num("zoommax", ZMAX));
  const clampDist = (d: number) => (zr.lock ? d : Math.min(1 / zr.min, Math.max(1 / zr.max, d)));
  const deg = THREE.MathUtils.degToRad;
  const view = {
    yaw: deg(num("yaw", THREE.MathUtils.radToDeg(HOME.yaw))),
    pitch: Math.min(1.5, Math.max(-1.5, deg(num("pitch", THREE.MathUtils.radToDeg(HOME.pitch))))),
    dist: Math.min(1 / ZMIN, Math.max(1 / ZMAX, 1 / (num("zoom", 1) || 1))),
    target: new THREE.Vector3(), spin: ["1", "si", "sì", "true"].includes(q.get("spin") ?? ""), radius: 10,
  };
  view.dist = clampDist(view.dist);
  const resetView = () => { stopFling(); view.yaw = HOME.yaw; view.pitch = HOME.pitch; if (!zr.lock) view.dist = clampDist(1); render(); changed(); };
  /** The view as URL parameters. */
  const viewParams = (): Record<string, string> => {
    const r = (v: number, k = 1) => String(Math.round(v * k) / k);
    const yaw = ((THREE.MathUtils.radToDeg(view.yaw) % 360) + 540) % 360 - 180;
    return {
      yaw: r(yaw), pitch: r(THREE.MathUtils.radToDeg(view.pitch)), zoom: r(1 / view.dist, 100), spin: view.spin ? "1" : "0",
      ...(zr.min !== ZMIN ? { zoommin: r(zr.min, 100) } : {}), ...(zr.max !== ZMAX ? { zoommax: r(zr.max, 100) } : {}), ...(zr.lock ? { zoomlock: "1" } : {}),
      ...(inertia !== 1 ? { inertia: String(inertia) } : {}), ...(bg !== BG ? { bg } : {}), ...(shadows ? {} : { shadows: "0" }), ...(gap !== GAP_DEFAULT ? { gap: String(gap) } : {}), ...(bevel !== BEVEL_DEFAULT ? { bevel: String(bevel) } : {}), ...(round ? { round: "1" } : {}),
      ...(light.level !== LIGHT.normal ? { light: String(light.level) } : {}), ...(light.color !== WHITE ? { lightcolor: light.color.slice(1) } : {}),
    };
  };
  let changeTimer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => { clearTimeout(changeTimer); changeTimer = setTimeout(onViewChange, 250); };
  /** What to look at: a sphere of this radius whose centre is at this height. */
  function frame(radius: number, height: number) {
    view.radius = radius;
    view.target.set(0, height, 0);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -radius * 3; sc.right = sc.top = radius * 3;
    sc.near = radius * 0.5; sc.far = radius * 10;
    key.position.set(0.55, 0.75, -0.35).setLength(radius * 4);
    sc.updateProjectionMatrix();
    render();
  }

  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  // Inertia: a drag let go while moving keeps the figure turning, slower and slower.
  // ?inertia=0 none, 1 normal, 2 twice as long (how long the turn lasts).
  let inertia = Math.max(0, num("inertia", 1));
  const fling = { yaw: 0, pitch: 0, t: 0, on: false }; // speed in radians per millisecond
  const stopFling = () => { fling.on = false; fling.yaw = fling.pitch = 0; };
  canvas.style.touchAction = inPage ? "pan-y" : "none";
  canvas.addEventListener("pointerdown", (e) => {
    if (fling.on) { stopFling(); changed(); }
    fling.t = performance.now();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer the browser does not know */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (pointers.size === 1) {
      const dy = -(e.clientX - p.x) * 0.008, dp = (e.clientY - p.y) * 0.008;
      view.yaw += dy;
      view.pitch = Math.min(1.5, Math.max(-1.5, view.pitch + dp));
      // the speed of the last moves, smoothed
      const now = performance.now(), dt = Math.max(8, now - fling.t); // events bunched together: not a jump in speed
      fling.t = now;
      fling.yaw = fling.yaw * 0.4 + (dy / dt) * 0.6;
      fling.pitch = fling.pitch * 0.4 + (dp / dt) * 0.6;
      const sp = Math.hypot(fling.yaw, fling.pitch), MAX = 0.012; // at most about 2 turns a second
      if (sp > MAX) { fling.yaw *= MAX / sp; fling.pitch *= MAX / sp; }
    } else stopFling();
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) zoom(pinch / d);
      pinch = d;
    }
    render();
  });
  const up = (e: PointerEvent) => {
    const one = pointers.size === 1;
    if (!pointers.delete(e.pointerId)) return;
    pinch = 0;
    // let go while still moving (the last move under 150 ms ago, fast enough): the figure goes on turning
    const fast = Math.hypot(fling.yaw, fling.pitch) > 0.0003;
    if (one && inertia > 0 && e.type === "pointerup" && fast && performance.now() - fling.t < 150) { fling.on = true; fling.t = performance.now(); render(); }
    else { stopFling(); changed(); }
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  if (!inPage) canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  function zoom(f: number) { if (zr.lock) return; view.dist = clampDist(view.dist * f); render(); changed(); }
  if (!inPage) window.addEventListener("keydown", (e) => {
    if ((e.target as Element | null)?.closest?.("input, select, textarea")) return;
    const step = 0.12;
    if (e.key === "ArrowLeft") view.yaw += step;
    else if (e.key === "ArrowRight") view.yaw -= step;
    else if (e.key === "ArrowUp") view.pitch = Math.min(1.5, view.pitch + step);
    else if (e.key === "ArrowDown") view.pitch = Math.max(-1.5, view.pitch - step);
    else if (e.key === "+" || e.key === "=") zoom(0.9);
    else if (e.key === "-") zoom(1.1);
    else return;
    render();
    changed();
  });

  function placeCamera() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    camera.aspect = w / h;
    // far enough to see the whole sphere, whatever the window's shape
    const fit = view.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2) * Math.min(1, camera.aspect)) * 1.15;
    const d = fit * view.dist * extraZoom();
    camera.position.set(
      view.target.x + d * Math.cos(view.pitch) * Math.sin(view.yaw),
      view.target.y + d * Math.sin(view.pitch),
      view.target.z + d * Math.cos(view.pitch) * Math.cos(view.yaw));
    camera.lookAt(view.target);
    camera.near = Math.max(0.1, d - view.radius * 4);
    camera.far = d + view.radius * 20;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(); // pick and toScreen use it before the next frame is drawn
    key.target.position.copy(view.target);
    floor.visible = camera.position.y > 0; // seen from below the floor would only hide the pieces
  }

  let queued = false, last = 0;
  function render() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  }
  function draw(now: number) {
    queued = false;
    const w = canvas.clientWidth, h = canvas.clientHeight, pr = renderer.getPixelRatio();
    if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) renderer.setSize(w, h, false);
    if (fling.on) {
      // the turn follows the clock, also when frames come slowly
      const dt = Math.min(200, Math.max(0, now - fling.t));
      fling.t = now;
      view.yaw += fling.yaw * dt;
      view.pitch = Math.min(1.5, Math.max(-1.5, view.pitch + fling.pitch * dt));
      const k = Math.exp(-dt / (500 * inertia)); // friction: slower and slower
      fling.yaw *= k; fling.pitch *= k;
      if (Math.hypot(fling.yaw, fling.pitch) < 0.00005) { stopFling(); changed(); }
      else render();
    }
    if (view.spin) {
      view.yaw += Math.min(0.05, (now - (last || now)) / 1000) * 0.5;
      last = now;
      render();
    } else last = 0;
    placeCamera();
    renderer.render(scene, camera);
  }
  new ResizeObserver(render).observe(canvas); // the window, or what is beside the canvas, has changed size
  canvas.addEventListener("webglcontextlost", () => onLost?.(true));
  canvas.addEventListener("webglcontextrestored", () => { onLost?.(false); render(); });

  /** Where a point of the canvas (client coordinates) first meets one of these objects, or null. */
  const ray = new THREE.Raycaster();
  function hit(x: number, y: number, objects: THREE.Object3D[]): THREE.Intersection | null {
    const r = canvas.getBoundingClientRect();
    placeCamera();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    scene.updateMatrixWorld(); // what was added after the last frame is found too
    return ray.intersectObjects(objects, true).find((h) => (h.object as THREE.Mesh).isMesh) ?? null;
  }
  /** The first of these objects under a point of the canvas, or null. */
  const pick = (x: number, y: number, objects: THREE.Object3D[]): THREE.Object3D | null => hit(x, y, objects)?.object ?? null;

  /** Where a point of the scene is on the page (client coordinates). */
  function toScreen(v: THREE.Vector3) {
    const r = canvas.getBoundingClientRect();
    placeCamera();
    const q = v.clone().project(camera);
    return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height };
  }

  const setSpin = (on: boolean) => { view.spin = on; render(); changed(); };

  const isFlinging = () => fling.on;
  /** The background: "rrggbb" or "none". */
  const getBackground = () => bg;
  const setBackground = (v: string) => { const c = parseColor(v); bg = v === "none" ? "none" : (c ? colorHex(c).slice(1) : BG); applyBackground(); render(); changed(); };
  const getLight = () => ({ ...light });
  /** The light: its intensity (%) and colour, either or both. */
  const setLight = ({ level = light.level, color = light.color }: { level?: number; color?: string }) => {
    light.level = lightLevel(level); light.color = lightColor(color);
    applyLight(light.level, light.color); render(); changed();
  };
  const hasShadows = () => shadows;
  const getGap = () => gap;
  /** The zoom limits: { min, max, lock, now } (zoom 1 = all in view). */
  const getZoomRange = () => ({ ...zr, now: 1 / view.dist, MIN: ZMIN, MAX: ZMAX });
  const setZoomRange = ({ min = zr.min, max = zr.max, lock = zr.lock }: { min?: number | string; max?: number | string; lock?: boolean } = {}) => {
    setRange(min, max);
    zr.lock = !!lock;
    view.dist = clampDist(view.dist);
    render();
    changed();
  };
  /** The groove, 0..100; the page builds its pieces again (rebuild). */
  const setGap = (v: number, rebuild: () => void) => { gap = Math.min(100, Math.max(0, Math.round(v))); rebuild(); render(); changed(); };
  const getBevel = () => bevel;
  const isRound = () => round;
  /** The round or the classic profile, on every piece at once. */
  const setRound = (on: boolean) => { round = on; scene.traverse((o) => { const m = materialOf(o); if (m?.userData.round) m.userData.round.value = on ? 1 : 0; }); render(); changed(); };
  /** The rounded edges, 0..100; the page builds its pieces again (rebuild). */
  const setBevel = (v: number, rebuild: () => void) => { bevel = Math.min(100, Math.max(0, Math.round(v))); rebuild(); render(); changed(); };
  function setShadows(on: boolean) {
    shadows = on;
    renderer.shadowMap.enabled = on;
    scene.traverse((o) => { const m = materialOf(o); if (m) m.needsUpdate = true; }); // the shaders change with the shadows
    render();
    changed();
  }
  /** Inertia on (the strength from the address, or 1) or off. */
  const startInertia = inertia || 1;
  const setInertia = (on: boolean) => { inertia = on ? startInertia : 0; if (!on) stopFling(); changed(); };
  const hasInertia = () => inertia > 0;

  return { THREE, scene, view, render, frame, piece, dispose, resetView, hit, pick, toScreen, viewParams, setSpin, isFlinging, setInertia, hasInertia, getBackground, setBackground, getLight, setLight, hasShadows, setShadows, getGap, setGap, getBevel, setBevel, isRound, setRound, getZoomRange, setZoomRange };
}

/**
 * Pieces in their own colours or all in one colour, chosen with a colour picker shown only then.
 * ?color=multi | rosso | rrggbb for this visit; the last choice is kept (shared by the two viewers).
 * onChange(color) gets the one colour ([r, g, b]) or null for the pieces' own. Returns get().
 */
/** The colour chosen: one colour, or null for the pieces' own; param() as the address writes it. */
export type ColorGetter = (() => RGB | null) & { param: () => string };

export function colorChoice(button: HTMLElement, picker: HTMLInputElement, onChange: (color: RGB | null) => void): ColorGetter {
  const KEY = "kuedro.viewer.color";
  const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* not kept */ } } };
  // in the address it wins and is not kept (a page inside another one must not change the visitor's choice)
  const fromUrl = new URLSearchParams(location.search).get("color");
  const asked = fromUrl ?? store.get();
  let mono: RGB | null = asked === "rosso" ? RED : asked === "multi" || asked == null ? null : parseColor(asked);
  let last = mono || parseColor(store.get() === "multi" ? "" : store.get()) || RED; // the colour the picker comes back with
  const show = () => {
    button.classList.toggle("on", !mono);
    picker.hidden = !mono;
    picker.value = colorHex(mono || last);
  };
  button.addEventListener("click", () => {
    mono = mono ? null : last;
    if (fromUrl == null) store.set(mono ? colorHex(mono) : "multi");
    show();
    onChange(mono);
  });
  picker.addEventListener("input", () => {
    mono = last = parseColor(picker.value) || RED;
    if (fromUrl == null) store.set(picker.value);
    onChange(mono);
  });
  show();
  const get = (() => mono) as ColorGetter;
  get.param = () => (mono ? colorHex(mono).slice(1) : "multi");
  return get;
}

/**
 * The look options of a page, the same in the two viewers: the background picker, «Trasparente»,
 * «Ombre», «Luce» (intensity and colour), the «Fessure» and «Smussatura» sliders (rebuild: the page builds its pieces again).
 */
/** The stage createStage makes. */
export type Stage = ReturnType<typeof createStage>;

/** The controls of lookOptions (bevel, round and light only where the page has them). */
export interface LookControls {
  picker: HTMLInputElement;
  clear: HTMLElement;
  shadows: HTMLElement;
  gap: HTMLInputElement;
  bevel?: HTMLInputElement | null;
  round?: HTMLElement | null;
  light?: HTMLInputElement | null;
  lightPick?: HTMLInputElement | null;
  rebuild: () => void;
}

export function lookOptions(stage: Stage, { picker, clear, shadows, gap, bevel, round, light, lightPick, rebuild }: LookControls) {
  let lastColor = stage.getBackground() === "none" ? "ece0c8" : stage.getBackground();
  const show = () => {
    const b = stage.getBackground();
    if (b !== "none") { picker.value = "#" + b; lastColor = b; }
    picker.disabled = b === "none";
    clear.classList.toggle("on", b === "none");
    shadows.classList.toggle("on", stage.hasShadows());
    gap.value = String(stage.getGap());
    if (bevel) bevel.value = String(stage.getBevel());
    round?.classList.toggle("on", stage.isRound());
    if (light) light.value = String(stage.getLight().level);
    if (lightPick) lightPick.value = stage.getLight().color;
  };
  picker.addEventListener("input", () => { stage.setBackground(picker.value); show(); });
  clear.addEventListener("click", () => { stage.setBackground(stage.getBackground() === "none" ? lastColor : "none"); show(); });
  shadows.addEventListener("click", () => { stage.setShadows(!stage.hasShadows()); show(); });
  round?.addEventListener("click", () => { stage.setRound(!stage.isRound()); show(); });
  light?.addEventListener("input", () => stage.setLight({ level: Number(light.value) }));
  lightPick?.addEventListener("input", () => stage.setLight({ color: lightPick.value }));
  // the pieces are built again at most once a frame while the slider moves
  let pending = false;
  gap.addEventListener("input", () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; stage.setGap(Number(gap.value), rebuild); });
  });
  let bevelPending = false;
  bevel?.addEventListener("input", () => {
    if (bevelPending) return;
    bevelPending = true;
    requestAnimationFrame(() => { bevelPending = false; stage.setBevel(Number(bevel!.value), rebuild); });
  });
  show();
}

/** Options kept as they came (another server, its key, the background, no panels). */
const PASSED = ["db", "dbkey", "ui"];
/**
 * Writes the page's options in its address (so a reload or a copied link shows the same), with the
 * view, the colour and the options passed in. Returns the options.
 */
export function syncUrl(own: Record<string, string | number | null | undefined>, stage: Stage, color: ColorGetter): Record<string, string> {
  const start = new URLSearchParams(location.search);
  const out: Record<string, string | number | null | undefined> = { ...own, color: color.param(), ...stage.viewParams() };
  for (const k of PASSED) if (start.has(k)) out[k] = start.get(k);
  for (const [k, v] of Object.entries(out)) if (v === "" || v == null) delete out[k];
  const clean = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, String(v)]));
  history.replaceState(null, "", "?" + new URLSearchParams(clean));
  return clean;
}

/**
 * The page's address with every option (link), the page alone inside an iframe, or the script that
 * puts it in any HTML page (embed.js). params(): the current options. button opens the panel.
 */
export function embedPanel(button: HTMLElement, params: () => Record<string, string>, stage: Stage): { refresh: () => void } {
  // a page of the game's folder (pezzi.html) or one with an address of its own (/viewer/, /viewerTS/)
  const [folder, file] = location.pathname.split("/").slice(-2), alone = !file || file === "index.html";
  const page = new URL(alone ? "." : file, location.href).href, kind = alone ? folder.replace(/TS$/, "") : file.replace(/\.html$/, "");
  const game = new URL("..", import.meta.url).href; // where embed.js is
  const box = document.createElement("div");
  box.id = "embed";
  box.className = "panel";
  box.hidden = true;
  box.innerHTML = `<b>Incorpora questa vista</b>
    <label class="col">Link<textarea id="embLink" rows="2" readonly></textarea></label>
    <label class="col">iframe<textarea id="embFrame" rows="3" readonly></textarea></label>
    <label class="col">Script (si possono cambiare i data-…)<textarea id="embScript" rows="4" readonly></textarea></label>
    <div class="row"><label><input id="embBare" type="checkbox" checked> solo la vista 3D (senza pannelli)</label>
    <label>Misura <input id="embW" type="number" value="640" min="100" step="10"> × <input id="embH" type="number" value="480" min="100" step="10"></label></div>
    <div class="row"><b>Zoom</b><label><input id="embZLock" type="checkbox"> fisso (quello di adesso)</label>
    <label>da <input id="embZMin" type="number" min="0.25" max="2.85" step="0.05"> a <input id="embZMax" type="number" min="0.25" max="2.85" step="0.05"></label></div>
    <div class="col">Anteprima (trascina l'angolo in basso a destra per cambiare la misura)
    <div id="embPrev"><iframe id="embPrevFrame" title="Anteprima" loading="lazy"></iframe></div></div>
    <div class="row"><button id="embCopyLink">Copia link</button><button id="embCopyFrame">Copia iframe</button><button id="embCopyScript">Copia script</button><button id="embClose">Chiudi</button></div>`;
  document.body.append(box);
  // the panel's inputs and text areas by id (all have value, select(), disabled)
  const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => box.querySelector<T>("#" + id)!;
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  // the zoom limits of the view (they are also in its address)
  function showZoom() {
    const z = stage.getZoomRange();
    $("embZLock").checked = z.lock;
    $("embZMin").value = String(z.min); $("embZMax").value = String(z.max);
    $("embZMin").disabled = $("embZMax").disabled = z.lock;
  }
  const zoomInput = () => { stage.setZoomRange({ min: $("embZMin").value, max: $("embZMax").value, lock: $("embZLock").checked }); showZoom(); fill(); };
  for (const id of ["embZLock", "embZMin", "embZMax"]) $(id).addEventListener("change", zoomInput);
  // the preview: the widget as it will be, at its size; dragging its corner changes the size
  const prev = $<HTMLDivElement>("embPrev"), frame = $<HTMLIFrameElement>("embPrevFrame");
  let sizing = false, srcTimer: ReturnType<typeof setTimeout> | undefined;
  function sizePreview(w: number, h: number) { sizing = true; prev.style.width = w + "px"; prev.style.height = h + "px"; requestAnimationFrame(() => { sizing = false; }); }
  new ResizeObserver(() => {
    if (sizing || box.hidden) return;
    $("embW").value = String(Math.round(prev.offsetWidth / 10) * 10);
    $("embH").value = String(Math.round(prev.offsetHeight / 10) * 10);
    fill(false);
  }).observe(prev);
  function fill(resize = true) {
    const p = new URLSearchParams(params());
    if ($("embBare").checked) p.set("ui", "0");
    const src = page + "?" + p;
    const w = Math.max(100, Number($("embW").value) || 640), h = Math.max(100, Number($("embH").value) || 480);
    $("embLink").value = page + "?" + new URLSearchParams(params());
    $("embFrame").value = `<iframe src="${esc(src)}" width="${w}" height="${h}" style="border:0" loading="lazy" allowfullscreen title="Kuedro 3D"></iframe>`;
    const data = [`data-kuedro="${kind}"`, ...[...p].map(([k, v]) => `data-${k}="${esc(v)}"`), `data-width="${w}"`, `data-height="${h}"`];
    $("embScript").value = `<div ${data.join(" ")}></div>\n<script src="${game}js/embed.js" defer></script>`;
    if (resize) sizePreview(w, h);
    // the preview page again only when its options change (and not at every step of a drag)
    clearTimeout(srcTimer);
    srcTimer = setTimeout(() => { if (!box.hidden && frame.getAttribute("src") !== src) frame.setAttribute("src", src); }, 400);
  }
  for (const id of ["embBare", "embW", "embH"]) $(id).addEventListener("input", () => fill());
  const copy = (id: string, b: HTMLElement) => {
    $(id).select();
    const done = () => { const t = b.textContent; b.textContent = "Copiato"; setTimeout(() => (b.textContent = t), 1200); };
    (navigator.clipboard?.writeText($(id).value) || Promise.reject()).then(done, () => { document.execCommand?.("copy"); done(); });
  };
  for (const [btn, id] of [["embCopyLink", "embLink"], ["embCopyFrame", "embFrame"], ["embCopyScript", "embScript"]])
    $(btn).addEventListener("click", (e) => copy(id, e.currentTarget as HTMLElement));
  $("embClose").addEventListener("click", () => { box.hidden = true; });
  button.addEventListener("click", () => { box.hidden = !box.hidden; if (!box.hidden) { showZoom(); fill(); } });
  // the view has settled: not over a zoom limit being written
  const writing = () => ["embZMin", "embZMax"].some((id) => $(id) === document.activeElement);
  return { refresh: () => { if (!box.hidden) { if (!writing()) showZoom(); fill(); } } };
}
