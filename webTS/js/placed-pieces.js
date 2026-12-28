// Pieces of a figure placed so far, on a stage, and the cells still empty, see-through: «Mostra la ricerca» of build.html
// (search-view.ts) and the figure of the page /stats (figure-view.ts).
import { JOLLY_COLOR, LEVEL } from "./level-data.js?v=a7966e9ff0";
import { S } from "./view3d.js?v=a7966e9ff0";
import { key } from "./game.js?v=a7966e9ff0";
/** How solid the pieces that change are. */
const CHANGING = 0.55;
const colorOf = (name) => LEVEL.pieces.find((p) => p.name === name)?.color ?? JOLLY_COLOR;
/** The colour of a piece for the page. */
export const pieceCss = (name) => `rgb(${colorOf(name).map((v) => Math.round(v * 255)).join(" ")})`;
export function createPlacedPieces(stage) {
    const { THREE } = stage;
    const root = new THREE.Group();
    root.visible = false;
    stage.scene.add(root);
    /** The pieces on the stage, by name and cells: only the ones that change are made again. */
    const shown = new Map();
    /** The cells still empty, see-through. */
    const empty = new Map();
    const emptyShape = new THREE.BoxGeometry(S * 0.96, S * 0.96, S * 0.96);
    const emptyLook = new THREE.MeshBasicMaterial({ color: 0x8a6a3a, transparent: true, opacity: 0.12, depthWrite: false });
    function clear() {
        stage.dispose([...shown.values()]);
        root.clear();
        shown.clear();
        empty.clear();
    }
    return {
        root,
        clear,
        /** Another figure, still without pieces. */
        open(cells) {
            clear();
            for (const c of cells) {
                const cube = new THREE.Mesh(emptyShape, emptyLook);
                cube.position.set(c[0] * S, c[1] * S, c[2] * S);
                empty.set(key(c), cube);
                root.add(cube);
            }
        },
        /** Puts these pieces on the stage and takes off the others: solid the first `fixed`, see-through the rest. */
        place(placed, fixed = placed.length) {
            const now = new Set(), full = new Set();
            for (const [i, { name, cells }] of placed.entries()) {
                const changes = i >= fixed, id = (changes ? "~" : "") + name + cells.map(key).join(" ");
                now.add(id);
                for (const c of cells)
                    full.add(key(c));
                if (shown.has(id))
                    continue;
                const { group, mat } = stage.piece(cells, colorOf(name), name.charCodeAt(0));
                if (changes)
                    Object.assign(mat, { transparent: true, opacity: CHANGING });
                shown.set(id, group);
                root.add(group);
            }
            for (const [id, group] of shown)
                if (!now.has(id)) {
                    stage.dispose([group]);
                    root.remove(group);
                    shown.delete(id);
                }
            for (const [k, cube] of empty)
                cube.visible = !full.has(k);
        },
    };
}
