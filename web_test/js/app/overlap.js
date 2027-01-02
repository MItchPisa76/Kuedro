// The pieces on top of each other.
import * as THREE from "../../vendor/three.module.min.js?v=82c7213894";
import { edgeBars, pieceEdges } from "../material.js?v=82c7213894";
import { settings } from "./settings.js?v=82c7213894";
import { S, game } from "./current-game.js?v=82c7213894";
import { cellToWorld, scene } from "./scene.js?v=82c7213894";
import { pieceGeometry } from "./piece-look.js?v=82c7213894";
import { provide } from "./links.js?v=82c7213894";
// The cells two pieces share, as red cubes seen through the wood (setting showOverlap).
export const overlapMat = new THREE.MeshBasicMaterial({ color: 0xff1a1a, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false });
const overlapMesh = new THREE.Mesh(new THREE.BufferGeometry(), overlapMat);
// white bars round them: on a red piece the red alone would not show
const overlapEdges = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true }));
overlapMesh.renderOrder = 6;
overlapEdges.renderOrder = 7;
export const overlapGroup = new THREE.Group();
overlapGroup.position.copy(cellToWorld([0, 0, 0]));
overlapGroup.add(overlapMesh, overlapEdges);
overlapGroup.visible = false;
scene.add(overlapGroup);
let overlapKey = "";
export function showOverlap() {
    const cells = settings.showOverlap ? game.sharedCells().map((s) => s.cell) : [];
    overlapGroup.visible = cells.length > 0;
    const k = cells.map(String).sort().join("|");
    if (!cells.length || k === overlapKey)
        return;
    overlapKey = k;
    overlapMesh.geometry.dispose();
    overlapEdges.geometry.dispose();
    overlapMesh.geometry = pieceGeometry(cells, [0, 0, 0], S);
    const lines = pieceEdges(cells, [0, 0, 0], S);
    overlapEdges.geometry = edgeBars(lines, S * 0.06);
    lines.dispose();
}
game.onChange(showOverlap);
provide({ showOverlap });
