// The print on a figure shown on a stage (view3d.ts), with the menu that chooses it (editor.ts): the same in build.html and viewer.html.
import { key } from "../game.js?v=966d3ed3c1";
import { GAP, S } from "../view3d.js?v=966d3ed3c1";
import { decodePrint } from "./code.js?v=966d3ed3c1";
import { printDecals } from "./decals.js?v=966d3ed3c1";
import { createPrintEditor } from "./editor.js?v=966d3ed3c1";
/** host: where the menu goes; changed: the player chose something. */
export function createStagePrint(stage, host, changed) {
    let carriers = [];
    let decals = null, drawn = ""; // the pictures ready, and of which print and figure they are
    const parts = [];
    const figure = () => carriers.flatMap((c) => c.cells);
    const wanted = () => `${editor.code()} ${figure().map(key).join(";")}`;
    const editor = createPrintEditor(host, {
        changed: () => { draw(); changed(); },
        moved: () => {
            decals?.move(decodePrint(editor.code()) ?? []);
            drawn = wanted();
            changed();
        },
    });
    /** Puts the print chosen now on the figure, in place of the one before. */
    function draw() {
        for (const m of parts.splice(0)) {
            m.removeFromParent();
            m.geometry.dispose();
        }
        if (wanted() !== drawn) {
            const print = decodePrint(editor.code());
            decals?.dispose();
            decals = print && carriers.length ? printDecals(print, figure(), stage.render) : null;
            drawn = wanted();
        }
        for (const { group, cells, origin = [0, 0, 0] } of carriers) {
            // on the wooden mesh: /webTS draws a print together with the mesh that carries it
            if (decals)
                for (const m of decals.on(cells, origin, S, (GAP * stage.getGap()) / 50)) {
                    group.children[0].add(m);
                    parts.push(m);
                }
            // the square piece's own logo gives way to the print, as in the game
            group.traverse((o) => { if (o.name === "logo")
                o.visible = !decals; });
        }
        editor.show(figure());
        stage.render();
    }
    return {
        /** The choice as a code (code.ts), "" for no print. */
        code: editor.code,
        /** Another choice; it is drawn at the next show. */
        set: editor.set,
        /** The figure as it is now, just built or changed. */
        show(list) { carriers = list; draw(); },
        /** For the tests: the groups with a part of the print. */
        printed: () => carriers.map((c) => c.group).filter((g) => !!g.getObjectByName("print")),
    };
}
