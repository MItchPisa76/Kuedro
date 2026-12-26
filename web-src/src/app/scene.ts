// The three.js scene: renderer, lights, wood textures, from a cell to the world and to the screen.
import * as THREE from "../../vendor/three.module.min.js";
import { $ } from "../dom.js";
import { beechTextures, parseColor } from "../material.js";
import type { Cell } from "../game.js";
import { LOOK, rgb } from "./looks.js";
import { settings } from "./settings.js";
import { D, S } from "./current-game.js";
import type { Pt } from "./gesture-options.js";

export const canvas = $<HTMLCanvasElement>("view");
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // gamma workflow, like Unity
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = settings.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.autoClear = false;
renderer.setClearColor(rgb(parseColor(settings.bg) ?? LOOK.background), 1);

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(LOOK.fov, 1, 0.3, 1000);
scene.add(camera);

// Lights
export const hemi = new THREE.HemisphereLight(
  rgb(LOOK.ambientSky), rgb(LOOK.ambientGround), Math.PI * LOOK.ambientBoost);
scene.add(hemi);

// Unity "Spot Light" is a child of the camera. Its range (10) is extended here so it reaches the board.
export const spot = new THREE.SpotLight(0xffffff, Math.PI * LOOK.spotIntensity, 0, THREE.MathUtils.degToRad(LOOK.spotAngle / 2), 0.45, 0);
spot.position.set(-1.6, 0.8, 0);
spot.castShadow = LOOK.spotShadow;
spot.shadow.mapSize.set(1024, 1024);
spot.shadow.bias = -0.0004;
spot.shadow.radius = 3;
camera.add(spot);
camera.add(spot.target);
spot.target.position.set(0, 0, -1);

// Highlight on the selected piece (MTCSelectionManagerCenter.UpdateSpotLight).
export const selLight = new THREE.PointLight(0xffffff, 0, 12, 0);
scene.add(selLight);

// Studio key light (legno): follows the camera, so the shadow always falls toward the front left
export const boardRadius = new THREE.Vector3(D[0], D[1], D[2]).length() * S / 2;
export let key: THREE.DirectionalLight | null = null;
if (LOOK.key) {
  key = new THREE.DirectionalLight(0xffffff, Math.PI * LOOK.key);
  const kd = LOOK.keyDir ?? [0, 1, 0];
  key.position.set(kd[0], kd[1], kd[2]).setLength(boardRadius * 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  key.shadow.radius = 6;
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -boardRadius * 2.6;
  sc.right = sc.top = boardRadius * 2.6;
  sc.near = boardRadius;
  sc.far = boardRadius * 8;
  camera.add(key);
  scene.add(key.target); // the centre of the board
}

// Textures: procedural beech (legno) or rosewood_veneer1 (unity), tinted by the piece colour
export let diffuse: THREE.Texture, normal: THREE.Texture;
if (LOOK.textures === "beech") ({ map: diffuse, normalMap: normal } = beechTextures());
else {
  const texLoader = new THREE.TextureLoader();
  diffuse = texLoader.load("textures/rosewood_diff_1k.jpg");
  normal = texLoader.load("textures/rosewood_nor_1k.jpg");
  for (const t of [diffuse, normal]) {
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
}

export const boardSize = new THREE.Vector3(D[0] * S, D[1] * S, D[2] * S);
export const cellToWorld = (c: Cell, out = new THREE.Vector3()) =>
  out.set((c[0] - (D[0] - 1) / 2) * S, (c[1] - (D[1] - 1) / 2) * S, (c[2] - (D[2] - 1) / 2) * S);
export const toScreen = (w: THREE.Vector3): Pt => { const q = w.clone().project(camera); return { x: ((q.x + 1) / 2) * window.innerWidth, y: ((1 - q.y) / 2) * window.innerHeight }; };
