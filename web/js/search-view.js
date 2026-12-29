// «Mostra la ricerca» of build.html: the pieces the search has placed at this moment, in the place of the cubes, and
// the choices it is trying: solid the pieces of the range it is in, which stay until it is finished, see-through the
// ones that change. A picture every now and then: the search itself makes many thousands of steps a second.
import { LEVEL } from "./level-data.js?v=4d639fb46d";
import { createPlacedPieces, pieceCss } from "./placed-pieces.js?v=4d639fb46d";
const PIECES = LEVEL.pieces.length + 1; // and the jolly
/** onBack: the cubes are wanted again, after a solution was shown. */
export function createSearchView(stage, box, onBack) {
    const pieces = createPlacedPieces(stage), { root, place } = pieces;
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
            dot.style.background = pieceCss(name);
            chip.append(dot, `${name} ${nth}/${of}`);
            chip.title = `Pezzo ${name}: prova ${nth} di ${of} possibili in quel punto`;
            return chip;
        }));
        return [el];
    }
    function clear() {
        pieces.clear();
        back.hidden = true;
        tries.hidden = false;
        words.textContent = waits.textContent = tries.textContent = "";
    }
    return {
        get visible() { return root.visible; },
        /** Shows the search of this figure; `at`: where its lowest corner is on the stage. */
        open(cells, at) {
            clear();
            pieces.open(cells);
            root.position.set(at.x, at.y, at.z);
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
