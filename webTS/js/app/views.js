// The board and the pieces in the scene.
import * as THREE from "../../vendor/three.module.min.js?v=01e31eb693";
import { pieceEdges, shadowFloor } from "../material.js?v=01e31eb693";
import { LOOK } from "./looks.js?v=01e31eb693";
import { settings } from "./settings.js?v=01e31eb693";
import { S, game } from "./current-game.js?v=01e31eb693";
import { boardRadius, boardSize, cellToWorld, scene } from "./scene.js?v=01e31eb693";
import { pieceGeometry } from "./piece-look.js?v=01e31eb693";
import { PieceView } from "./piece-view.js?v=01e31eb693";
import { provide } from "./links.js?v=01e31eb693";
function buildBoard() {
    const g = new THREE.Group();
    const h = boardSize.clone().multiplyScalar(0.5);
    // floor grid under the figure: one square per column of the target
    const lines = [];
    const foot = new Set(game.targetCells.map((c) => c[0] + "," + c[2]));
    for (const k of foot) {
        const [x, z] = k.split(",").map(Number);
        const x0 = -h.x + x * S, z0 = -h.z + z * S;
        lines.push(x0, -h.y, z0, x0 + S, -h.y, z0, x0 + S, -h.y, z0, x0 + S, -h.y, z0 + S, x0 + S, -h.y, z0 + S, x0, -h.y, z0 + S, x0, -h.y, z0 + S, x0, -h.y, z0);
    }
    const grid = new THREE.BufferGeometry();
    grid.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
    const floorGrid = new THREE.LineSegments(grid, new THREE.LineBasicMaterial({ color: 0x5a4a32, transparent: true, opacity: 0.55 }));
    floorGrid.name = "floorGrid";
    g.add(floorGrid);
    // the target figure: a faint ghost with its outline (Unity: SolutionPrimalCube wires)
    const ghostGeo = pieceGeometry(game.targetCells, [0, 0, 0], 0);
    const ghost = new THREE.Mesh(ghostGeo, new THREE.MeshBasicMaterial({ color: 0x5a4a32, transparent: true, opacity: 0.07, depthWrite: false }));
    ghost.position.copy(cellToWorld([0, 0, 0]));
    const outline = new THREE.LineSegments(pieceEdges(game.targetCells, [0, 0, 0], S, 0), new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: LOOK.outline }));
    outline.position.copy(ghost.position);
    ghost.name = "targetGhost";
    g.add(ghost, outline);
    // floor that only shows shadows
    const floor = shadowFloor(boardRadius * 12, -h.y - 0.02, LOOK.shadow);
    floor.name = "shadowFloor";
    floor.visible = settings.shadows;
    g.add(floor);
    return g;
}
scene.add(buildBoard());
export const views = game.pieces.map((p) => new PieceView(p));
export const viewOf = (p) => views[p.index];
provide({ views });
