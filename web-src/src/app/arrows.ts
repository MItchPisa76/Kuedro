// The arrows of a gesture.
import { find } from "../dom.js";
import type { Piece } from "../game.js";
import { settings } from "./settings.js";
import { toScreen } from "./scene.js";
import { centreOf, len2, zoneRadius, type Chosen, type GestureOption, type Pt } from "./gesture-options.js";

// the arrows: an SVG over the page
export const SVGNS = "http://www.w3.org/2000/svg";
const guide = document.createElementNS(SVGNS, "svg");
guide.id = "gestureGuide";
guide.innerHTML = "<g></g>";
document.body.appendChild(guide);
export const guideG = find(guide, "g");
export function drawGuide(paths: { pts: Pt[]; cls: string }[]) {
  guideG.innerHTML = "";
  if (!settings.arrows) paths = [];
  for (const { pts, cls } of paths) {
    const el = document.createElementNS(SVGNS, "path");
    el.setAttribute("d", "M" + pts.map((q) => q.x.toFixed(1) + "," + q.y.toFixed(1)).join(" L"));
    el.setAttribute("class", cls);
    guideG.appendChild(el);
    // the arrow's head, a small triangle at the end, pointing the way the path goes
    const e = pts[pts.length - 1], f = pts[Math.max(0, pts.length - 3)];
    const l = Math.hypot(e.x - f.x, e.y - f.y) || 1, ux = (e.x - f.x) / l, uy = (e.y - f.y) / l, h = 13;
    const head = document.createElementNS(SVGNS, "path");
    head.setAttribute("d", `M${e.x + ux * 4},${e.y + uy * 4} L${e.x - ux * h - uy * h * 0.6},${e.y - uy * h + ux * h * 0.6} L${e.x - ux * h + uy * h * 0.6},${e.y - uy * h - ux * h * 0.6} Z`);
    head.setAttribute("class", "head " + cls);
    guideG.appendChild(head);
  }
  guide.classList.toggle("on", paths.length > 0);
}
export function drawMoveGuide(piece: Piece, options: GestureOption[], chosen: Chosen | null = null) {
  const c = toScreen(centreOf(piece));
  const paths: { pts: Pt[]; cls: string }[] = [];
  const R = zoneRadius();
  for (const o of options)
    for (const sign of [1, -1]) {
      // always as long, up to the rim of the circle
      const k = (sign * R) / (len2(o.v) || 1);
      paths.push({ pts: [{ x: c.x + o.v.x * k * 0.2, y: c.y + o.v.y * k * 0.2 }, { x: c.x + o.v.x * k, y: c.y + o.v.y * k }],
        cls: "move" + (chosen && chosen.o.axis === o.axis && chosen.sign === sign ? " chosen" : "") });
    }
  drawGuide(paths);
}
export function drawTurnGuide(options: GestureOption[], chosen: Chosen | null = null) {
  const paths: { pts: Pt[]; cls: string }[] = [];
  for (const o of options)
    for (const { sign, pts } of o.arcs ?? [])
      paths.push({ pts, cls: "turn" + (chosen && chosen.o.axis === o.axis && chosen.sign === sign ? " chosen" : "") });
  drawGuide(paths);
}
