import { encodeFigure, loadFigures } from "../figures.js?v=aa91c56954";
import { printDecals } from "../print-decals.js?v=aa91c56954";
import { decodePrint } from "../face-print.js?v=aa91c56954";
import { $ } from "../dom.js?v=aa91c56954";
import { settings } from "./settings.js?v=aa91c56954";
import { game, goal } from "./current-game.js?v=aa91c56954";
import { state } from "./state.js?v=aa91c56954";
import { later } from "./links.js?v=aa91c56954";
// the print on the sides of the figure: each piece in its place carries its part. It is, first of all, the one of the address,
// then the one saved in this browser with the figure (build.html), the figure's own on the server, the general one of ⚙
const addressPrint = new URLSearchParams(location.search).get("print");
const savedFigure = goal && loadFigures().find((f) => f.code === encodeFigure(goal.cells));
/** The print saved here, until the server says its own: after that only if the server has not taken it. */
const savedPrint = () => (savedFigure?.print && (!state.levelRow || savedFigure.print !== savedFigure.printSent) ? savedFigure.print : "");
const printCode = () => addressPrint ?? (savedPrint() || settings.print);
let printed = printCode();
const newFacePrint = () => { const print = decodePrint(printed); return print && printDecals(print, game.targetCells); };
export let facePrint = newFacePrint();
/** Shows the print chosen now, if it is another. */
export function applyFacePrint() {
    if (later.printBox.code() !== settings.print)
        later.printBox.set(settings.print); // not while a text is about to be written
    $("setPrintOwn").classList.toggle("hidden", printCode() === settings.print);
    if (printCode() !== printed) {
        printed = printCode();
        for (const v of later.views)
            v.clearPrint();
        facePrint?.dispose();
        facePrint = newFacePrint();
        later.buildPreview();
    }
    for (const v of later.views)
        v.showLogos();
}
