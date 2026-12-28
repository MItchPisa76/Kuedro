// The print on the faces of a figure (chosen in build.html): a picture that covers one or more sides of the whole
// figure and is divided among the pieces that lie there. No page and no 3D here (tests/face-print.test.mjs);
// print-decals.ts draws it.
import { key, type Cell } from "./game.js";
import { msg } from "./i18n.js";

/** The sides of a figure: outwards (n), and to the right (u) and up (v) for who looks at them. Front: towards the camera at the start. */
export const SIDES = {
  front: { label: msg("Davanti"), n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  back: { label: msg("Dietro"), n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  left: { label: msg("Sinistra"), n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  right: { label: msg("Destra"), n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  top: { label: msg("Sopra"), n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  bottom: { label: msg("Sotto"), n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
} as const;
export type Side = keyof typeof SIDES;
export const SIDE_NAMES = Object.keys(SIDES) as Side[];

export const PRINT_TEXT_MAX = 24;
/** Where the picture is on its side: moved to the right and up by x and y, and how large, all in % (of the side's width and height, and of its own size); turn: clockwise, in degrees. */
export interface Place { x: number; y: number; zoom: number; turn: number }
export const HOME: Readonly<Place> = { x: 0, y: 0, zoom: 100, turn: 0 };
export const MOVE_MAX = 100, ZOOM = { min: 20, max: 400 };
/** What is printed, and where. text: "" is the Kuedro logo; places: the sides where the picture is not in the middle at its own size. */
export interface FacePrint { sides: Side[]; text: string; places: Partial<Record<Side, Place>> }
/** A place within its limits, in whole numbers; the turn goes round, from -179 to 180. */
export function cleanPlace({ x, y, zoom, turn }: Place): Place {
  const within = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v) || 0));
  return { x: within(x, -MOVE_MAX, MOVE_MAX), y: within(y, -MOVE_MAX, MOVE_MAX), zoom: within(zoom, ZOOM.min, ZOOM.max), turn: 180 - ((((180 - Math.round(turn)) % 360) + 360) % 360) };
}
const atHome = (p: Place) => p.x === HOME.x && p.y === HOME.y && p.zoom === HOME.zoom && p.turn === HOME.turn;

export const cleanPrintText = (text: string): string => text.replace(/\s+/g, " ").trim().slice(0, PRINT_TEXT_MAX);

/**
 * As it is kept and put in an address: "front.top" (the logo) or "front.top~TEXT"; "" for no print. A side with its
 * picture moved, resized or turned has its place, x,y,zoom and, if turned, turn: "front(10,-5,150).top(0,0,100,45)". The server checks it (SQLServer goals-nt.js).
 */
export function encodePrint({ sides, text, places }: FacePrint): string {
  const words = cleanPrintText(text);
  const written = SIDE_NAMES.filter((s) => sides.includes(s)).map((s) => {
    const p = cleanPlace(places[s] ?? HOME);
    return atHome(p) ? s : `${s}(${p.x},${p.y},${p.zoom}${p.turn ? "," + p.turn : ""})`;
  });
  return written.length ? written.join(".") + (words ? "~" + words : "") : "";
}
/** The print of a code; null: none, or not a code. */
export function decodePrint(code: string | null | undefined): FacePrint | null {
  const [, names = "", text = ""] = /^([a-z.\d(),-]+)(?:~(.*))?$/s.exec(code ?? "") ?? [];
  const asked = new Map(names.split(".").map((one): [string, Place | null] => {
    const [, side = "", x, y, zoom, turn = 0] = /^([a-z]+)(?:\((-?\d+),(-?\d+),(\d+)(?:,(-?\d+))?\))?$/.exec(one) ?? [];
    return [side, zoom ? cleanPlace({ x: +x, y: +y, zoom: +zoom, turn: +turn }) : null];
  }));
  const sides = SIDE_NAMES.filter((s) => asked.has(s)), places: FacePrint["places"] = {};
  for (const s of sides) { const p = asked.get(s); if (p && !atHome(p)) places[s] = p; }
  return sides.length ? { sides, text: cleanPrintText(text), places } : null;
}

export const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The cell k steps away from c. */
export const step = (c: Cell, d: readonly number[], k = 1): Cell => c.map((v, i) => v + d[i] * k);

/** A side of a figure to print on: its size in cells, and where each cell seen from there is on it (from the bottom left). */
export interface PrintedSide { side: Side; width: number; height: number; at: Map<string, { x: number; y: number }> }

/** What of a figure is seen from a side: in each line of sight the first cell, so the steps of a pyramid are printed too. */
export function printedSide(cells: Cell[], side: Side): PrintedSide {
  const { n, u, v } = SIDES[side];
  const us = cells.map((c) => dot(c, u)), vs = cells.map((c) => dot(c, v));
  const u0 = Math.min(...us), v0 = Math.min(...vs);
  const nearest = new Map<string, Cell>();
  cells.forEach((c, i) => {
    const line = us[i] + "," + vs[i], other = nearest.get(line);
    if (!other || dot(c, n) > dot(other, n)) nearest.set(line, c);
  });
  return {
    side, width: Math.max(...us) - u0 + 1, height: Math.max(...vs) - v0 + 1,
    at: new Map([...nearest.values()].map((c) => [key(c), { x: dot(c, u) - u0, y: dot(c, v) - v0 }])),
  };
}
