// What «Salva» of build.html does with the figure on the page. The figure chosen with «Seleziona» (or saved last) is the one
// being changed: saved by its own name it stays itself, even with other cubes; by another name it is a new figure and the one
// chosen stays as it is. The figures of the game never change: a copy is made. Two figures may have the same shape (clones,
// figures.ts shapeCode): it is allowed, and told. Only rules, no page (tests/save-plan.test.mjs).
import { cleanTitle, freeTitle, shapeCode, uniqueTitle } from "./figures.js?v=b8496d0d88";
const withShape = (figures, shape) => figures.filter((f) => shapeCode(f.code) === shape);
/** The first code of this shape no figure has. */
function freeCode(figures, shape) {
    const used = new Set(figures.map((f) => f.code));
    let code = shape;
    for (let n = 2; used.has(code); n++)
        code = `${shape}.${n}`;
    return code;
}
export function planSave({ shape, written, typed, editing, figures }) {
    const name = cleanTitle(written), same = withShape(figures, shape);
    // nothing chosen: with a shape there is already it is that figure, unless it was given another name
    const from = editing ?? same.find((f) => f.title === name) ?? (typed && name ? null : same[0] ?? null);
    const wanted = name || from?.title || freeTitle(new Set(figures.map((f) => f.title)));
    const others = figures.filter((f) => f.code !== from?.code), itself = !!from && wanted === from.title, moved = !!from && shapeCode(from.code) !== shape;
    const made = { from, alike: itself && !moved ? same.filter((f) => f.code !== from.code) : same };
    if (itself && !moved)
        return { is: "keep", code: from.code, title: wanted, ...made };
    if (itself && !from.game)
        return { is: "change", code: freeCode(others, shape), title: wanted, ...made };
    return { is: itself ? "copy" : "new", code: freeCode(figures, shape), title: uniqueTitle(wanted, new Set(figures.map((f) => f.title))), ...made };
}
/** «A», «B» e altre 3 */
function list(figures) {
    const first = figures.slice(0, 2).map((f) => `«${f.title}»`).join(", "), more = figures.length - 2;
    return first + (more > 0 ? ` e ${more === 1 ? "un'altra" : `altre ${more}`}` : "");
}
/** What «Salva» is about to do, when it is more than keeping the figure; "" otherwise. */
export function planText({ is, title, from, alike }) {
    const what = {
        keep: "",
        change: `«Salva» cambia la forma di «${title}».`,
        copy: `«${from?.title}» è una figura del gioco e resta com'è: «Salva» crea la copia «${title}».`,
        new: from ? `«Salva» crea una figura nuova, «${title}»: «${from.title}» resta com'è.` : "",
    }[is];
    const warning = alike.length ? `⚠ Questa forma c'è già: ${list(alike)}.` + (is === "keep" ? "" : " Sarà un clone, con le soluzioni in comune.") : "";
    return [warning, what].filter(Boolean).join(" ");
}
