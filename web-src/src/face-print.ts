// The print on the faces of a figure (chosen in build.html): a picture that covers one or more sides of the whole
// figure and is divided among the pieces that lie there. No page and no 3D here (tests/face-print.test.mjs);
// print-decals.ts draws it.
import { key, type Cell } from "./game.js";

/** The sides of a figure: outwards (n), and to the right (u) and up (v) for who looks at them. Front: towards the camera at the start. */
export const SIDES = {
  front: { label: "Davanti", n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  back: { label: "Dietro", n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  left: { label: "Sinistra", n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  right: { label: "Destra", n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  top: { label: "Sopra", n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  bottom: { label: "Sotto", n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
} as const;
export type Side = keyof typeof SIDES;
export const SIDE_NAMES = Object.keys(SIDES) as Side[];

export const PRINT_TEXT_MAX = 24;
/** What is printed, and where. text: "" is the Kuedro logo. */
export interface FacePrint { sides: Side[]; text: string }

export const cleanPrintText = (text: string): string => text.replace(/\s+/g, " ").trim().slice(0, PRINT_TEXT_MAX);

/** As it is kept and put in an address: "front.top" (the logo) or "front.top~TEXT"; "" for no print. */
export function encodePrint({ sides, text }: FacePrint): string {
  const words = cleanPrintText(text);
  return sides.length ? SIDE_NAMES.filter((s) => sides.includes(s)).join(".") + (words ? "~" + words : "") : "";
}
/** The print of a code; null: none, or not a code. */
export function decodePrint(code: string | null | undefined): FacePrint | null {
  const [, names, text = ""] = /^([a-z.]+)(?:~(.*))?$/s.exec(code ?? "") ?? [];
  const asked = (names ?? "").split("."), sides = SIDE_NAMES.filter((s) => asked.includes(s));
  return sides.length ? { sides, text: cleanPrintText(text) } : null;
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
