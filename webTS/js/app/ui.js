// The parts of the page used everywhere, the messages (`toast`), a tap on a card (`onTap`).
import { $ } from "../dom.js?v=fea20e4c59";
export const stillMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
export const ui = {
    tray: $("tray"), controls: $("controls"), pieceName: $("pieceName"), pieceStatus: $("pieceStatus"),
    jollyForms: $("jollyForms"), jollyPanel: $("jollyPanel"), jollyGrid: $("jollyGrid"),
    progress: $("progress"), solved: $("solved"), solvedCheer: $("solvedCheer"), toast: $("toast"),
    solCount: $("solCount"),
    holes: $("holes"),
    goalBtn: $("goalBtn"), goalName: $("goalName"), goalPanel: $("goalPanel"), goalGrid: $("goalGrid"), solvedInfo: $("solvedInfo"),
};
let toastTimer;
export function toast(msg, ms = 2600) {
    ui.toast.textContent = msg;
    ui.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.add("hidden"), ms);
}
/** Tap = pointer down and up without moving (so scrolling the tray does not select). */
export function onTap(el, fn) {
    let sx = 0, sy = 0, down = false;
    el.addEventListener("pointerdown", (e) => { down = true; sx = e.clientX; sy = e.clientY; });
    el.addEventListener("pointerup", (e) => {
        if (down && Math.hypot(e.clientX - sx, e.clientY - sy) < 12)
            fn();
        down = false;
    });
    el.addEventListener("pointercancel", () => (down = false));
}
