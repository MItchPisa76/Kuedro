// The zones of a piece: where it moves from (the middle) and turns from (the ring round it), and the point it is
// held by while dragging, joined to the pointer. With a piece selected they are only that one's (see activePiece).
import type { Piece } from "../game.js";
import { t } from "./language.js";
import { settings } from "./settings.js";
import { canvas, toScreen } from "./scene.js";
import { viewOf } from "./views.js";
import { gestures } from "./controls.js";
import { MIDDLE } from "./gesture-options.js";
import { SVGNS } from "./arrows.js";
import { state } from "./state.js";
import { later } from "./links.js";

export const zones = document.createElementNS(SVGNS, "svg");
zones.id = "gestureZones";
zones.innerHTML = `<path class="zone-turn"/><circle class="zone-move"/><text class="zone-label zl-move">${t("sposta")}</text><text class="zone-label zl-turn">${t("ruota")}</text><line class="grab-line"/><circle class="grab-dot" r="7"/>`;
document.body.appendChild(zones);
canvas.addEventListener("pointerleave", () => { if (!state.drag) { state.hoverPiece = null; state.hoverZone = ""; } });
const ring2 = (cx: number, cy: number, r: number) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
export function drawZones() {
  // «SketchUp», the piece still: a click on a zone chooses, so they show in any case
  const still = later.axisMode() === "still";
  const piece = state.drag ? state.drag.piece : still ? state.selected : state.hoverPiece;
  const show = (settings.zones || still) && later.axisMode() !== "turn" && gestures() && piece && piece.onBoard && (state.drag ? state.drag.kind !== "rot" : true);
  zones.classList.toggle("on", !!show);
  if (!show) return;
  const z = later.grabZone(piece!, 0, 0), c = state.drag?.kind === "edge" ? state.drag.centre : z.c, rm = z.r * MIDDLE;
  const [turn, move, lm, lt, line, dot] = [...zones.children] as SVGElement[];
  const set = (el: Element, attrs: Record<string, number | string>) => { for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v)); };
  // the ring: outer circle with the middle cut out
  turn.setAttribute("d", ring2(c.x, c.y, z.r) + " " + ring2(c.x, c.y, rm));
  set(move, { cx: c.x, cy: c.y, r: rm });
  const active = state.drag ? (state.drag.kind === "edge" ? "edge" : "middle") : state.hoverZone;
  zones.dataset.active = active;
  set(lm, { x: c.x, y: c.y + 4 });
  set(lt, { x: c.x, y: c.y - (rm + z.r) / 2 + 4 });
  // the held point follows the piece; a line to the pointer shows how far it lags
  const held = state.drag?.grabLocal ? toScreen(viewOf(piece!).mesh.localToWorld(state.drag.grabLocal.clone())) : null;
  dot.style.display = line.style.display = held ? "" : "none";
  if (held) {
    set(dot, { cx: held.x, cy: held.y });
    set(line, { x1: held.x, y1: held.y, x2: state.drag?.px ?? held.x, y2: state.drag?.py ?? held.y });
  }
}
