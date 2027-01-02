// The print on the sides of the figure (face-print.ts) in viewer.html: its controls («Serigrafia») and its parts on the
// pieces. A figure of goalsNT may have its own (the option print of its row): it shows until another is chosen here.
// In the address: ?print=front.top or front.top~TEXT, none for no print; ?logocolor=rrggbb the ink (gold without it).
import { $ } from "./dom.js?v=72d9f20043";
import { decodePrint } from "./face-print.js?v=72d9f20043";
import { LOGO_GOLD, logoColor, setLogoColor } from "./material.js?v=72d9f20043";
import { createPrintBox } from "./print-box.js?v=72d9f20043";
import { printDecals } from "./print-decals.js?v=72d9f20043";
import { GAP, S } from "./view3d.js?v=72d9f20043";
const NONE = "none";
/** changed: the player chose something (the address is to be written again). */
export function createViewerPrint(stage, params, changed) {
    /** The code chosen here ("" for no print), or null: the figure's own. */
    let chosen = params.get("print");
    if (chosen === NONE)
        chosen = "";
    let own = "", figure = "", cells = [], pieces = [];
    let color = logoColor(params.get("logocolor") ?? "");
    let decals = null, drawn = ""; // the pictures ready, and of which print and figure they are
    const parts = [];
    const code = () => chosen ?? own;
    /** Puts the print chosen now on the pieces, in place of the one before. */
    function draw() {
        for (const m of parts.splice(0)) {
            m.removeFromParent();
            m.geometry.dispose();
        }
        const print = decodePrint(code()), wanted = print ? `${code()}|${figure}` : "";
        if (wanted !== drawn) {
            decals?.dispose();
            decals = print && printDecals(print, cells, stage.render);
            drawn = wanted;
        }
        for (const p of pieces) {
            // on the wooden mesh: /webTS draws a print together with the mesh that carries it
            if (decals)
                for (const m of decals.on(p.cells, [0, 0, 0], S, GAP * stage.getGap() / 50)) {
                    p.group.children[0].add(m);
                    parts.push(m);
                }
            // the square piece's own logo gives way to the print, as in the game
            p.group.traverse((o) => { if (o.name === "logo")
                o.visible = !decals; });
        }
        $("printOwn").hidden = !own || chosen === null;
        stage.render();
    }
    const box = createPrintBox({ sides: "printSides", what: "printWhat", text: "printText", button: "chip", on: "sel" }, () => {
        chosen = box.code();
        draw();
        changed();
    });
    const picker = $("logoPick");
    function setColor(c) { color = logoColor(c); setLogoColor(color); picker.value = color; stage.render(); }
    picker.addEventListener("input", () => { setColor(picker.value); changed(); });
    $("logoDefault").addEventListener("click", () => { setColor(LOGO_GOLD); changed(); });
    $("printOwn").addEventListener("click", () => { chosen = null; box.set(own); draw(); changed(); });
    setColor(color);
    box.set(code());
    return {
        /** The pieces shown, just built; key: of which figure they are; ownPrint: the figure's own print, a code. */
        show(key, ownPrint, list) {
            if (figure !== key) {
                [figure, own] = [key, ownPrint];
                if (chosen === null)
                    box.set(own);
            }
            pieces = list;
            cells = list.flatMap((p) => p.cells);
            draw();
        },
        /** As the address writes them. */
        params: () => ({ print: chosen === null ? "" : chosen || NONE, logocolor: color === LOGO_GOLD ? "" : color.slice(1) }),
        /** For the tests: the pieces with a part of the print. */
        printed: () => pieces.filter((p) => !!p.group.getObjectByName("print")).map((p) => p.group.userData.piece),
    };
}
