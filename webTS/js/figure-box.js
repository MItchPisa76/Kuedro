// The box beside the first chart of /stats: the chosen figure in 3D and, for a point of the way of the search, the pieces of its
// combination. A combination is a range: the first pieces, already in their places, that all its solutions have in common.
import { SEARCH_VERSION } from "./cover-search.js?v=a7966e9ff0";
import { $ } from "./dom.js?v=a7966e9ff0";
import { piecesOf, searchOf } from "./figure-search.js?v=a7966e9ff0";
import { createFigureView } from "./figure-view.js?v=a7966e9ff0";
import { decodeFigure } from "./figures.js?v=a7966e9ff0";
import { pieceCss } from "./placed-pieces.js?v=a7966e9ff0";
import { hasWebGL } from "./webgl.js?v=a7966e9ff0";
const number = (n) => n.toLocaleString("it-IT", { useGrouping: "always" });
/** What a range gave, in words. */
export function rangeText({ ordered, at }) {
    const { found, done, share } = ordered[at], solutions = `${number(found)} ${found === 1 ? "soluzione" : "soluzioni"}`;
    return `Range ${number(at + 1)} di ${number(ordered.length)}: `
        + (done ? found ? solutions : "nessuna soluzione" : `${share || found ? `${solutions} finora` : "ancora da esplorare"}`);
}
export function createFigureBox() {
    const note = $("figureNote"), whole = $("wholeFigure");
    let view = null, cells = null, search = null;
    let title = "", missing = "", readable = false, opened = null, pinned = null;
    if (hasWebGL())
        view = createFigureView($("view"));
    else
        $("view").hidden = true; // the words are enough
    function say(head, ...lines) {
        const b = document.createElement("b");
        b.textContent = head;
        note.replaceChildren(b, ...lines);
    }
    function chip({ name }) {
        const span = document.createElement("span"), dot = document.createElement("i");
        dot.style.background = pieceCss(name);
        span.append(dot, name);
        return span;
    }
    function show(c) {
        whole.hidden = !pinned;
        if (!c || c.at < 0) {
            if (cells)
                view?.show(null);
            say(title, missing);
            return;
        }
        const pieces = cells && readable ? piecesOf(search ??= searchOf(cells), c.ordered[c.at].prefix) : null;
        if (cells)
            view?.show(pieces);
        const what = document.createElement("div");
        what.textContent = rangeText(c);
        say(`Al ${c.where} del percorso`, ...(pieces?.length ? ["Pezzi fissi: ", ...pieces.map(chip)]
            : [pieces ? "Nessun pezzo fisso: il range comincia dalla figura vuota." : missing || "Questa ricerca è di una versione vecchia: i pezzi non si possono ricostruire."]), what);
    }
    whole.onclick = () => { pinned = null; show(null); };
    return {
        /** The figure of a search, whole. code: that of its shape, null when it is not known (asked: the server has answered). version: of the search. */
        open(name, code, asked, version) {
            title = name;
            readable = version === SEARCH_VERSION;
            pinned = null;
            if (code !== opened) {
                opened = code;
                cells = code ? decodeFigure(code) : null;
                search = null;
                if (view)
                    $("view").hidden = !cells;
                if (cells)
                    view?.open(cells);
            }
            missing = cells ? "" : asked ? "La forma di questa figura non è nel database." : "Chiedo la forma al server…";
            show(null);
        },
        /** A point of the way while the pointer is there; null: it has left. */
        point(c) { show(c ?? pinned); },
        /** Stays until «Figura intera», or another. */
        pin(c) { pinned = c; show(c); },
    };
}
