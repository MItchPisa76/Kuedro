// The print in viewer.html («Serigrafia»): the menu of build.html, the colour of the ink, and the address.
// A figure of goalsNT may have its own print (the option print of its row): it shows until another is chosen here.
// In the address: ?print=CODE (code.ts), none for no print; ?logocolor=rrggbb the ink (gold without it).
import { $ } from "../dom.js?v=4797c20308";
import { LOGO_GOLD, logoColor, setLogoColor } from "../material.js?v=4797c20308";
import { createStagePrint } from "./on-stage.js?v=4797c20308";
const NONE = "none";
/** changed: the player chose something (the address is to be written again). */
export function createViewerPrint(stage, params, changed) {
    /** The code chosen here ("" for no print), or null: the figure's own. */
    let chosen = params.get("print");
    if (chosen === NONE)
        chosen = "";
    let own = "", figure = "", shown = [];
    let color = logoColor(params.get("logocolor") ?? "");
    const showOwn = () => { $("printOwn").hidden = !own || chosen === null; };
    let writing = 0;
    const print = createStagePrint(stage, $("printEditor"), () => {
        chosen = print.code();
        showOwn();
        // once the hand stops: a browser refuses an address that changes at each step of a drag
        clearTimeout(writing);
        writing = window.setTimeout(changed, 150);
    });
    const picker = $("logoPick");
    function setColor(c) { color = logoColor(c); setLogoColor(color); picker.value = color; stage.render(); }
    picker.addEventListener("input", () => { setColor(picker.value); changed(); });
    $("logoDefault").addEventListener("click", () => { setColor(LOGO_GOLD); changed(); });
    $("printOwn").addEventListener("click", () => { chosen = null; print.set(own); print.show(shown); showOwn(); changed(); });
    setColor(color);
    print.set(chosen ?? "");
    return {
        /** The pieces shown, just built; key: of which figure they are; ownPrint: the figure's own print, a code. */
        show(key, ownPrint, list) {
            if (figure !== key) {
                [figure, own] = [key, ownPrint];
                if (chosen === null)
                    print.set(own);
            }
            shown = list;
            print.show(list);
            showOwn();
        },
        /** As the address writes them. */
        params: () => ({ print: chosen === null ? "" : chosen || NONE, logocolor: color === LOGO_GOLD ? "" : color.slice(1) }),
        /** For the tests: the pieces with a part of the print. */
        printed: () => print.printed().map((g) => g.userData.piece),
    };
}
