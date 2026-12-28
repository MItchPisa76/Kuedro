// The empty places no one can see.
import * as THREE from "../../vendor/three.module.min.js?v=06405a352e";
import { hiddenEmpty } from "../game.js?v=06405a352e";
import { pieceEdges } from "../material.js?v=06405a352e";
import { t } from "./language.js?v=06405a352e";
import { S, game } from "./current-game.js?v=06405a352e";
import { ui } from "./ui.js?v=06405a352e";
import { cellToWorld, scene } from "./scene.js?v=06405a352e";
import { pieceGeometry } from "./piece-look.js?v=06405a352e";
// Empty cells of the figure walled in on every side by the pieces placed: shown in light blue through
// the pieces (red would vanish on red wood), with a warning, since there is no way to look at them.
export const holeMat = new THREE.MeshBasicMaterial({ color: 0x2ec4ff, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false });
export const holeMesh = new THREE.Mesh(undefined, holeMat);
holeMesh.renderOrder = 10;
const holeEdges = new THREE.LineSegments(undefined, new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
holeEdges.renderOrder = 11;
holeMesh.add(holeEdges);
holeMesh.visible = false;
holeMesh.position.copy(cellToWorld([0, 0, 0]));
scene.add(holeMesh);
let holeKey = "";
function showHoles() {
    const cells = game.solved ? [] : hiddenEmpty(game);
    const k = cells.map(String).join("|");
    if (k === holeKey)
        return;
    holeKey = k;
    holeMesh.geometry?.dispose();
    holeMesh.visible = cells.length > 0;
    holeEdges.geometry?.dispose();
    if (cells.length) {
        holeMesh.geometry = pieceGeometry(cells, [0, 0, 0], S * 0.12);
        holeEdges.geometry = pieceEdges(cells, [0, 0, 0], S, S * 0.12);
    }
    const n = cells.length;
    ui.holes.textContent = n === 1 ? t("⚠ 1 posto vuoto nascosto dentro la figura") : t("⚠ {n} posti vuoti nascosti dentro la figura", { n });
    ui.holes.classList.toggle("hidden", !n);
    ui.holes.dataset.cells = k;
}
game.onChange(showHoles);
