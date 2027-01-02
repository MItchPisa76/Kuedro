import { t } from "./language.js?v=c40791fb63";
import { settings } from "./settings.js?v=c40791fb63";
import { canvas, toScreen } from "./scene.js?v=c40791fb63";
import { viewOf } from "./views.js?v=c40791fb63";
import { gestures } from "./controls.js?v=c40791fb63";
import { MIDDLE } from "./gesture-options.js?v=c40791fb63";
import { SVGNS } from "./arrows.js?v=c40791fb63";
import { state } from "./state.js?v=c40791fb63";
import { later } from "./links.js?v=c40791fb63";
export const zones = document.createElementNS(SVGNS, "svg");
zones.id = "gestureZones";
zones.innerHTML = `<path class="zone-turn"/><circle class="zone-move"/><text class="zone-label zl-move">${t("sposta")}</text><text class="zone-label zl-turn">${t("ruota")}</text><line class="grab-line"/><circle class="grab-dot" r="7"/>`;
document.body.appendChild(zones);
canvas.addEventListener("pointerleave", () => { if (!state.drag) {
    state.hoverPiece = null;
    state.hoverZone = "";
} });
const ring2 = (cx, cy, r) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
export function drawZones() {
    // «SketchUp», the piece still: a click on a zone chooses, so they show in any case
    const still = later.axisMode() === "still";
    const piece = state.drag ? state.drag.piece : still ? state.selected : state.hoverPiece;
    const show = (settings.zones || still) && later.axisMode() !== "turn" && gestures() && piece && piece.onBoard && (state.drag ? state.drag.kind !== "rot" : true);
    zones.classList.toggle("on", !!show);
    if (!show)
        return;
    const z = later.grabZone(piece, 0, 0), c = state.drag?.kind === "edge" ? state.drag.centre : z.c, rm = z.r * MIDDLE;
    const [turn, move, lm, lt, line, dot] = [...zones.children];
    const set = (el, attrs) => { for (const [k, v] of Object.entries(attrs))
        el.setAttribute(k, String(v)); };
    // the ring: outer circle with the middle cut out
    turn.setAttribute("d", ring2(c.x, c.y, z.r) + " " + ring2(c.x, c.y, rm));
    set(move, { cx: c.x, cy: c.y, r: rm });
    const active = state.drag ? (state.drag.kind === "edge" ? "edge" : "middle") : state.hoverZone;
    zones.dataset.active = active;
    set(lm, { x: c.x, y: c.y + 4 });
    set(lt, { x: c.x, y: c.y - (rm + z.r) / 2 + 4 });
    // the held point follows the piece; a line to the pointer shows how far it lags
    const held = state.drag?.grabLocal ? toScreen(viewOf(piece).mesh.localToWorld(state.drag.grabLocal.clone())) : null;
    dot.style.display = line.style.display = held ? "" : "none";
    if (held) {
        set(dot, { cx: held.x, cy: held.y });
        set(line, { x1: held.x, y1: held.y, x2: state.drag?.px ?? held.x, y2: state.drag?.py ?? held.y });
    }
}
