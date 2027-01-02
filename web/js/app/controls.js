// How the pieces are moved: buttons, gestures, or along one axis at a time as in SketchUp («Bottoni», «Gesti», «SketchUp»).
import { $ } from "../dom.js?v=6295334295";
import { t } from "./language.js?v=6295334295";
import { device } from "./device.js?v=6295334295";
import { ADMIN, CONTROLS, profile, store } from "./settings.js?v=6295334295";
import { DEFAULT_PROFILE } from "../profiles.js?v=6295334295";
import { toast } from "./ui.js?v=6295334295";
import { state } from "./state.js?v=6295334295";
const hasMouse = window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches; // also a touch laptop with a mouse
/** A screen to touch, also beside a mouse: the plugins that need fingers are only there (Plugin.touch). */
export const hasTouch = navigator.maxTouchPoints > 0;
// what was chosen for the device is for who plays the simple game: a profile asked for by name keeps its own
const usual = ADMIN || (profile && profile.name !== DEFAULT_PROFILE) ? null : device?.steer;
state.controlsMode = [new URLSearchParams(location.search).get("controls"), store.get("kuedro.controls"), usual, profile?.controls].find((m) => CONTROLS.includes(m ?? "")) || "gesti";
/** The pieces taken with the pointer, not moved by the buttons: «Gesti» and «SketchUp». */
export const gestures = () => state.controlsMode !== "bottoni";
/** «SketchUp»: gestures too, but the moves go along one axis at a time (axis-moves.ts). */
export const axisByAxis = () => state.controlsMode === "sketchup";
/** The button of each choice in ⚙ and what it says when chosen. */
const CHOICES = [
    { mode: "bottoni", id: "ctlButtons", says: () => t("Comandi: bottoni.") },
    { mode: "gesti", id: "ctlGestures", says: () => hasMouse ? t("Comandi: gesti. Trascina i pezzi con il mouse, tasto destro per ruotare.")
            : t("Comandi: gesti. Trascina i pezzi con un dito, ruotali con due dita.") },
    { mode: "sketchup", id: "ctlSketchup", says: () => hasMouse ? t("Comandi: SketchUp. Il pezzo preso segue il mouse, ogni clic cambia direzione, clic destro per lasciarlo.")
            : t("Comandi: SketchUp. Trascina il pezzo lungo la linea colorata, un tocco cambia direzione, «Fatto» per lasciarlo.") },
];
export function applyControls() {
    document.body.classList.toggle("gestures", gestures());
    document.body.classList.toggle("axisbyaxis", axisByAxis());
    for (const { mode, id } of CHOICES)
        $(id).classList.toggle("btn--on", state.controlsMode === mode);
}
for (const { mode, id, says } of CHOICES)
    $(id).addEventListener("click", () => {
        state.controlsMode = mode;
        store.set("kuedro.controls", mode);
        applyControls();
        toast(says(), mode === "sketchup" ? 5000 : undefined);
    });
applyControls();
