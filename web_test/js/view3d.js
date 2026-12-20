// A small 3D stage for the viewers (viewer.html, pezzi.html): the game's wooden pieces on a floor
// with a soft shadow, a camera that orbits around them (drag, wheel, pinch, arrow keys), drawn only
// when something changes.
import * as THREE from "../vendor/three.module.min.js?v=40f6030310";
import { pieceGeometry, pieceEdges, beechTextures, woodMaterial, parseColor, colorHex } from "./material.js?v=40f6030310";

THREE.ColorManagement.enabled = false; // gamma workflow, like the game

export const S = 3, GAP = 0.03 * S; // cell size and groove, as in the game ("legno" look)
export const RED = [0.88, 0.11, 0.16]; // the red of the real set

/**
 * The stage on a canvas. Returns { THREE, scene, view, render, frame, piece, resetView }.
 * extraZoom(): a factor on the camera distance (the solution viewer's explosion makes the figure larger).
 */
export function createStage(canvas, { extraZoom = () => 1 } = {}) {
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.ShadowMaterial({ opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  scene.add(floor);

  const { map, normalMap } = beechTextures();
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.25 });

  /** A wooden piece on these cells (cell coordinates, pivot at 0): { group, mat }. */
  function piece(cells, color, seed = 0) {
    const mat = woodMaterial({ color, map, normalMap, normalScale: 0.2, roughness: 0.42, bevel: 0.14, cavity: 0.32 });
    const mesh = new THREE.Mesh(pieceGeometry(cells, [0, 0, 0], S, GAP, seed), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.add(mesh, new THREE.LineSegments(pieceEdges(cells, [0, 0, 0], S, GAP), edgeMat));
    return { group, mat };
  }
  /** Frees the geometries and materials of these groups (the shared edge material stays). */
  function dispose(groups) {
    for (const g of groups) g.traverse((o) => { o.geometry?.dispose(); if (o.material && o.material !== edgeMat) o.material.dispose(); });
  }

  // ---------------------------------------------------------------- orbit view
  const HOME = { yaw: -0.6, pitch: 0.55 };
  const view = { yaw: HOME.yaw, pitch: HOME.pitch, dist: 1, target: new THREE.Vector3(), spin: false, radius: 10 };
  const resetView = () => { view.yaw = HOME.yaw; view.pitch = HOME.pitch; view.dist = 1; render(); };
  /** What to look at: a sphere of this radius whose centre is at this height. */
  function frame(radius, height) {
    view.radius = radius;
    view.target.set(0, height, 0);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -radius * 3; sc.right = sc.top = radius * 3;
    sc.near = radius * 0.5; sc.far = radius * 10;
    key.position.set(0.55, 0.75, -0.35).setLength(radius * 4);
    sc.updateProjectionMatrix();
    render();
  }

  const pointers = new Map();
  let pinch = 0;
  canvas.style.touchAction = "none";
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
    if (e.target.closest("input, select, textarea")) return;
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
    key.target.position.copy(view.target);
    floor.visible = camera.position.y > 0; // seen from below the floor would only hide the pieces
  }

  let queued = false, last = 0;
  function render() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  }
  function draw(now) {
    queued = false;
    const w = canvas.clientWidth, h = canvas.clientHeight, pr = renderer.getPixelRatio();
    if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) renderer.setSize(w, h, false);
    if (view.spin) {
      view.yaw += Math.min(0.05, (now - (last || now)) / 1000) * 0.5;
      last = now;
      render();
    } else last = 0;
    placeCamera();
    renderer.render(scene, camera);
  }
  window.addEventListener("resize", render);

  /** The first of these objects under a point of the canvas (client coordinates), or null. */
  const ray = new THREE.Raycaster();
  function pick(x, y, objects) {
    const r = canvas.getBoundingClientRect();
    placeCamera();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(objects, true).find((h) => h.object.isMesh);
    return hit ? hit.object : null;
  }

  /** Where a point of the scene is on the page (client coordinates). */
  function toScreen(v) {
    const r = canvas.getBoundingClientRect();
    placeCamera();
    const q = v.clone().project(camera);
    return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height };
  }

  return { THREE, scene, view, render, frame, piece, dispose, resetView, pick, toScreen };
}

/**
 * Pieces in their own colours or all in one colour, chosen with a colour picker shown only then.
 * ?color=multi | rosso | rrggbb for this visit; the last choice is kept (shared by the two viewers).
 * onChange(color) gets the one colour ([r, g, b]) or null for the pieces' own. Returns get().
 */
export function colorChoice(button, picker, onChange) {
  const KEY = "kuedro.viewer.color";
  const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* not kept */ } } };
  const asked = new URLSearchParams(location.search).get("color") ?? store.get();
  let mono = asked === "rosso" ? RED : asked === "multi" || asked == null ? null : parseColor(asked);
  let last = mono || parseColor(store.get() === "multi" ? "" : store.get()) || RED; // the colour the picker comes back with
  const show = () => {
    button.classList.toggle("on", !mono);
    picker.hidden = !mono;
    picker.value = colorHex(mono || last);
  };
  button.addEventListener("click", () => {
    mono = mono ? null : last;
    store.set(mono ? colorHex(mono) : "multi");
    show();
    onChange(mono);
  });
  picker.addEventListener("input", () => {
    mono = last = parseColor(picker.value) || RED;
    store.set(picker.value);
    onChange(mono);
  });
  show();
  return () => mono;
}
