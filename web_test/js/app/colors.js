// The colour of the pieces.
import { $ } from "../dom.js?v=83e40ea204";
import { colorHex, parseColor } from "../material.js?v=83e40ea204";
import { LOOK, LOOK_NAME } from "./looks.js?v=83e40ea204";
import { store } from "./settings.js?v=83e40ea204";
import { pieceColor } from "./piece-look.js?v=83e40ea204";
import { views } from "./views.js?v=83e40ea204";
import { formThumbs, goalThumbs } from "./thumbs.js?v=83e40ea204";
import { state } from "./state.js?v=83e40ea204";
// colour of the pieces
const colorPick = $("colorPick"), colorMulti = $("colorMulti");
export function applyColors() {
    for (const v of views)
        v.setColor(pieceColor(v.piece));
    const paint = (t, c) => { t.mesh.material.color.setRGB(c[0], c[1], c[2]); t.mesh.material.emissive.setRGB(c[0], c[1], c[2]); };
    for (const ft of formThumbs)
        paint(ft, state.mono || ft.mesh.userData.color);
    for (const gt of goalThumbs)
        paint(gt, state.mono || [0.86, 0.7, 0.5]);
    colorPick.value = colorHex(state.mono || LOOK.color || [0.88, 0.11, 0.16]);
    colorMulti.classList.toggle("btn--on", !state.mono);
}
colorPick.addEventListener("input", () => {
    state.mono = parseColor(colorPick.value);
    store.set("kuedro.color." + LOOK_NAME, colorPick.value);
    applyColors();
});
colorMulti.addEventListener("click", () => {
    state.mono = state.mono ? null : LOOK.color || parseColor(colorPick.value);
    store.set("kuedro.color." + LOOK_NAME, state.mono ? colorHex(state.mono) : "multi");
    applyColors();
});
applyColors();
