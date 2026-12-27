// «Mostra la ricerca» of build.html: the pieces the search has placed at this moment, in the place of the cubes, and
// the choices it is trying: solid the pieces of the range it is in, which stay until it is finished, see-through the
// ones that change. A picture every now and then: the search itself makes many thousands of steps a second.
import { JOLLY_COLOR, LEVEL } from "./level-data.js?v=5eba8fdfec";
import { S } from "./view3d.js?v=5eba8fdfec";
import { key } from "./game.js?v=5eba8fdfec";
const PIECES = LEVEL.pieces.length + 1; // and the jolly
const colorOf = (name) => LEVEL.pieces.find((p) => p.name === name)?.color ?? JOLLY_COLOR;
/** How solid the pieces that change are. */
const CHANGING = 0.55;
const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`;
/** onBack: the cubes are wanted again, after a solution was shown. */
export function createSearchView(stage, box, onBack) {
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
    const words = document.createElement("div"), waits = document.createElement("div"), back = document.createElement("button"), tries = document.createElement("div");
    tries.className = "tries";
    back.id = "showCubes";
    back.textContent = "Torna ai cubi";
    back.addEventListener("click", onBack);
    box.append(words, waits, back, tries);
    /** A line with the pieces and the choice each one is at; nothing if there are none. */
    function line(title, placed) {
        if (!placed.length)
            return [];
        const el = document.createElement("div");
        el.append(Object.assign(document.createElement("b"), { textContent: title }), ...placed.map(({ name, nth, of }) => {
            const chip = document.createElement("span"), dot = document.createElement("i");
            dot.style.background = css(colorOf(name));
            chip.append(dot, `${name} ${nth}/${of}`);
            chip.title = `Pezzo ${name}: prova ${nth} di ${of} possibili in quel punto`;
            return chip;
        }));
        return [el];
    }
    function clear() {
        stage.dispose([...shown.values()]);
        root.clear();
        shown.clear();
        empty.clear();
        back.hidden = true;
        tries.hidden = false;
        words.textContent = waits.textContent = tries.textContent = "";
    }
    /** Puts these pieces on the stage and takes off the others: solid the first `fixed`, see-through the rest. */
    function place(placed, fixed) {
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
        /** After open: a solution of the figure, whole. */
        show(solution) {
            place(Object.entries(solution).map(([name, cells]) => ({ name, cells })), PIECES);
            words.textContent = "La soluzione trovata.";
            back.hidden = false;
            tries.hidden = true;
        },
        close() {
            clear();
            root.visible = false;
            box.hidden = true;
        },
        /** Why the picture stands still, or "". */
        wait(text) { if (root.visible)
            waits.textContent = text; },
        look({ placed, fixed, nodes }) {
            if (!root.visible)
                return;
            place(placed, fixed);
            words.textContent = `Pezzi messi: ${placed.length} di ${PIECES} · ${nodes.toLocaleString("it-IT")} prove`;
            tries.replaceChildren(...line("Fissi in questo range:", placed.slice(0, fixed)), ...line("Cambiano:", placed.slice(fixed)));
            stage.render();
        },
    };
}
