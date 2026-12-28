// Buttons or gestures («Bottoni», «Gesti»).
import { $ } from "../dom.js?v=e50662af2b";
import { t } from "./language.js?v=e50662af2b";
import { CONTROLS, profile, store } from "./settings.js?v=e50662af2b";
import { toast } from "./ui.js?v=e50662af2b";
import { state } from "./state.js?v=e50662af2b";
const hasMouse = window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches; // also a touch laptop with a mouse
state.controlsMode = [new URLSearchParams(location.search).get("controls"), store.get("kuedro.controls"), profile?.controls].find((m) => CONTROLS.includes(m ?? "")) || "gesti";
export const gestures = () => state.controlsMode === "gesti";
export function applyControls() {
    document.body.classList.toggle("gestures", gestures());
    $("ctlButtons").classList.toggle("btn--on", !gestures());
    $("ctlGestures").classList.toggle("btn--on", gestures());
}
for (const [id, m] of [["ctlButtons", "bottoni"], ["ctlGestures", "gesti"]])
    $(id).addEventListener("click", () => {
        state.controlsMode = m;
        store.set("kuedro.controls", m);
        applyControls();
        toast(!gestures() ? t("Comandi: bottoni.") : hasMouse ? t("Comandi: gesti. Trascina i pezzi con il mouse, tasto destro per ruotare.")
            : t("Comandi: gesti. Trascina i pezzi con un dito, ruotali con due dita."));
    });
applyControls();
