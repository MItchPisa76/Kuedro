// The small pictures on the cards, and where a card is in the scene.
import * as THREE from "../../vendor/three.module.min.js";
import type { Goal } from "../game.js";
import { lighting } from "../light.js";
import { LOOK, rgb } from "./looks.js";
import { game, goals } from "./current-game.js";
import { ui } from "./ui.js";
import { camera, hemi, key, spot } from "./scene.js";
import { orbit } from "./camera.js";
import { pieceGeometry, pieceMaterial } from "./piece-look.js";
import { PieceView } from "./piece-view.js";
import { state } from "./state.js";
import { later, provide } from "./links.js";

// Jolly forms for the picker: thumbnails only
/** A thumbnail for a card: a mesh in its own group, and its size. */
export interface Thumb { group: THREE.Group; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; radius: number }
export const formThumbs: Thumb[] = game.jolly?.forms
  ? game.jolly.forms.map((f) => {
      const g = pieceGeometry(f.cells, f.cells[0]);
      g.computeBoundingBox();
      const m = new THREE.Mesh(g, pieceMaterial(state.mono || f.color));
      m.userData.color = f.color;
      m.position.copy(g.boundingBox!.getCenter(new THREE.Vector3())).multiplyScalar(-1);
      const grp = new THREE.Group();
      grp.add(m);
      return { group: grp, mesh: m, radius: g.boundingBox!.getSize(new THREE.Vector3()).length() / 2 };
    })
  : [];

// Target figures for the picker: thumbnails in a neutral wood colour
export const goalThumb = (gl: Goal): Thumb => {
  const g = pieceGeometry(gl.cells, [0, 0, 0], 0);
  g.computeBoundingBox();
  const m = new THREE.Mesh(g, pieceMaterial(state.mono || [0.86, 0.7, 0.5]));
  m.position.copy(g.boundingBox!.getCenter(new THREE.Vector3())).multiplyScalar(-1);
  const grp = new THREE.Group();
  grp.add(m);
  return { group: grp, mesh: m, radius: g.boundingBox!.getSize(new THREE.Vector3()).length() / 2 };
};
export const goalThumbs = goals.map(goalThumb);

export const thumbScene = new THREE.Scene();
const thumbHemi = new THREE.HemisphereLight(rgb(LOOK.ambientSky), rgb(LOOK.ambientGround), Math.PI * LOOK.ambientBoost);
thumbScene.add(thumbHemi);
export const thumbKey = new THREE.DirectionalLight(0xffffff, Math.PI * 0.9);
thumbKey.position.set(-2, 3, 4);
thumbScene.add(thumbKey);
/** «Luce»: on the board and on the cards' pictures alike (the lamp of the selected piece follows in `frame`). */
export const setLight = lighting([hemi, spot, ...(key ? [key] : []), thumbHemi, thumbKey]);
export const thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
export const thumbHolder = new THREE.Group();
thumbScene.add(thumbHolder);

export const THUMB_LABEL = 14; // px at the bottom of a card kept for its label: the piece is drawn a bit higher
/** Distance of the thumbnails' camera from a piece of this radius. */
export const thumbDistance = (radius: number) => radius / Math.sin(THREE.MathUtils.degToRad(thumbCam.fov / 2)) * 1.02;
/** The slow turn of the pictures on the cards at time t (seconds). */
export const thumbTurn = (t: number) => new THREE.Euler(0.45, t * 0.6, 0.15);
/**
 * Where a piece of the board has to be to look like its picture on its card in the tray: the flights
 * start and end there. A card scrolled away counts as just past the edge of the tray. Null with the tray hidden.
 */
export function trayPose(v: PieceView) {
  const card = later.trayCards[v.piece.index].el.getBoundingClientRect(), tray = ui.tray.getBoundingClientRect();
  if (!card.width || !tray.width) return null;
  const x = THREE.MathUtils.clamp(card.left + card.width / 2, tray.left - card.width / 2, tray.right + card.width / 2);
  const high = card.height - THUMB_LABEL, y = card.top + high / 2;
  camera.updateMatrixWorld();
  // on the near side of the board, so that it passes in front of the other pieces (nearer, it would look huge on the way)
  const depth = orbit.dist * 0.75;
  const ahead = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(depth).add(camera.position).project(camera).z;
  const pos = new THREE.Vector3((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2, ahead).unproject(camera);
  // pixels per world unit: on the card and on the board's camera at that depth
  const pxPerUnit = (px: number, fov: number, dist: number) => px / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2) * dist);
  const scale = pxPerUnit(high, thumbCam.fov, thumbDistance(v.thumbRadius)) / pxPerUnit(window.innerHeight, camera.fov, depth);
  const quat = camera.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(thumbTurn(performance.now() / 1000)));
  pos.add(v.thumbMesh.position.clone().multiplyScalar(scale).applyQuaternion(quat)); // the picture is centred on the piece's box
  return { pos, quat, scale };
}

provide({ trayPose });
