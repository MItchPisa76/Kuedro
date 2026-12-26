// «Mostra la ricerca» of build.html: the pieces the search has placed at this moment, in the place of the cubes, and
// the choices it is trying. A picture every now and then: the search itself makes many thousands of steps a second.
import { JOLLY_COLOR, LEVEL } from "./level-data.js?v=dfc176b0ce";
import { S } from "./view3d.js?v=dfc176b0ce";
import { key } from "./game.js?v=dfc176b0ce";
const PIECES = LEVEL.pieces.length + 1; // and the jolly
const colorOf = (name) => LEVEL.pieces.find((p) => p.name === name)?.color ?? JOLLY_COLOR;
const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`;
export function createSearchView(stage, box) {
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
    const words = document.createElement("div"), waits = document.createElement("div"), tries = document.createElement("div");
    tries.className = "tries";
    box.append(words, waits, tries);
    let steps = 0;
    function clear() {
        stage.dispose([...shown.values()]);
        root.clear();
        shown.clear();
        empty.clear();
        steps = 0;
        words.textContent = waits.textContent = tries.textContent = "";
    }
    return {
        get visible() { return root.visible; },
        /** Shows the search of this figure; `at`: where its lowest corner is on the stage. */
        open(cells, at) {
            clear();
            root.position.set(at.x, at.y, at.z);
            for (const c of cells) {
                const cube = new THREE.Mesh(emptyShape, emptyLook);
                cube.position.set(c[0] * S, c[1] * S, c[2] * S);
                empty.set(key(c), cube);
                root.add(cube);
            }
            root.visible = true;
            box.hidden = false;
            words.textContent = "Aspetto dal server i range da provare…";
        },
        close() {
            clear();
            root.visible = false;
            box.hidden = true;
        },
        /** Why the picture stands still, or "". */
        wait(text) { if (root.visible)
            waits.textContent = text; },
        look(placed, nodes) {
            if (!root.visible)
                return;
            const now = new Set(), full = new Set();
            for (const { name, cells } of placed) {
                const id = name + cells.map(key).join(" ");
                now.add(id);
                for (const c of cells)
                    full.add(key(c));
                if (shown.has(id))
                    continue;
                const { group } = stage.piece(cells, colorOf(name), name.charCodeAt(0));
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
            steps += nodes;
            words.textContent = `Pezzi messi: ${placed.length} di ${PIECES} · ${steps.toLocaleString("it-IT")} prove`;
            tries.replaceChildren(...placed.map(({ name, nth, of }) => {
                const chip = document.createElement("span"), dot = document.createElement("i");
                dot.style.background = css(colorOf(name));
                chip.append(dot, `${name === "J" ? "Jolly" : name} ${nth}/${of}`);
                chip.title = `Pezzo ${name === "J" ? "jolly" : name}: prova ${nth} di ${of} possibili in quel punto`;
                return chip;
            }));
            stage.render();
        },
    };
}
