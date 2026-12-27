// The figures made by the player (build.html): how they are written in an address, checked and kept in
// this browser. No page and no 3D here, so it can be tested with Node (tests/figures.test.mjs).
import { boxCells, key, type Cell, type Goal, type Solution } from "./game.js";

/** The cubes of every figure: 12 pieces of 5 and the square one of 4. */
export const CUBES = 64;
/** The largest side of a figure, in cubes. */
export const MAX_SIDE = 16;
export const TITLE_MAX = 30;

/** A figure made by the player, as it is kept in the browser. */
/** sent: the server has it (shared-figures.ts). */
/** Until the server has it: fresh, it is a new figure, not the one the server may have with this shape; replaces: the codes it had before, the last first. */
/** print: what is printed on its sides (face-print.ts); printSent: the print the server has taken. */
export interface CustomFigure { title: string; code: string; solution: Solution | null; sent?: boolean; fresh?: boolean; replaces?: string[]; print?: string; printSent?: string }

/** The cells moved so that the lowest corner of their box is at 0,0,0. */
export function normalise(cells: Cell[]): Cell[] {
  const lo = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i])));
  return cells.map((c) => c.map((v, i) => v - lo[i]));
}
/** The sides of the box around these cells (their lowest corner at 0,0,0). */
export const sides = (cells: Cell[]): number[] => [0, 1, 2].map((i) => Math.max(...cells.map((c) => c[i])) + 1);

// ---------------------------------------------------------------- the code of a figure
// "4x4x4-__________8": the sides of its box, then one bit per cell (boxCells order) in base64url. The same
// shape in the same position always has the same code, so the code also names the figure in the game. Another figure with the
// same shape (a clone) has a number after it: "4x4x4-__________8.2".

/** The code of the shape alone, without the number of a clone. */
export const shapeCode = (code: string): string => code.replace(/\.\d+$/, "");

export function encodeFigure(cells: Cell[]): string {
  if (!cells.length) return "";
  const at = normalise(cells), dims = sides(at), full = new Set(at.map(key));
  const box = boxCells(dims), bytes = new Uint8Array(Math.ceil(box.length / 8));
  box.forEach((c, i) => { if (full.has(key(c))) bytes[i >> 3] |= 128 >> (i & 7); });
  return dims.join("x") + "-" + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The cells of a code, or null when it is not one. */
export function decodeFigure(code: string): Cell[] | null {
  const m = /^(\d+)x(\d+)x(\d+)-([\w-]+)(?:\.\d+)?$/.exec(code);
  if (!m) return null;
  const dims = m.slice(1, 4).map(Number);
  if (dims.some((d) => d < 1 || d > MAX_SIDE)) return null;
  let bytes: string;
  try { bytes = atob(m[4].replace(/-/g, "+").replace(/_/g, "/")); } catch { return null; }
  const cells = boxCells(dims).filter((_, i) => (bytes.charCodeAt(i >> 3) || 0) & (128 >> (i & 7)));
  return cells.length ? normalise(cells) : null;
}

/** A solution as the server keeps it (SQLServer figures.js): for each cell of the figure, in the order of its code, the letter of its piece. */
export function solutionOf(text: string, cells: Cell[]): Solution {
  const sol: Solution = {};
  decodeFigure(encodeFigure(cells))!.forEach((c, i) => (sol[text[i]] ||= []).push(c));
  return sol;
}

// ---------------------------------------------------------------- checks

/** The parts of a figure: groups of cubes joined by a face. */
export function parts(cells: Cell[]): Cell[][] {
  const left = new Map(cells.map((c) => [key(c), c]));
  const out: Cell[][] = [];
  for (const start of cells) {
    if (!left.delete(key(start))) continue;
    const part = [start];
    for (const c of part)
      for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const n = c.map((v, i) => v + d[i]);
        if (left.delete(key(n))) part.push(n);
      }
    out.push(part);
  }
  return out;
}

/**
 * Whether the parts of a 64 cube figure can be filled at all: every piece lies in one part, so each part
 * takes a multiple of 5 cubes, and one of them 4 more (the square piece). Quick, before the real search.
 */
export function partsFit(cells: Cell[]): boolean {
  const rest = parts(cells).map((p) => p.length % 5);
  return rest.filter((r) => r === 4).length === 1 && rest.every((r) => r === 0 || r === 4);
}

// ---------------------------------------------------------------- in the game

const PREFIX = "mia-";
/** The name of a player's figure among the game's goals (?goal=mia-...): its code, so a link holds all of it. */
export const goalName = (code: string): string => PREFIX + code;
export const isCustomName = (name: string | null): boolean => !!name?.startsWith(PREFIX);
export const codeOfName = (name: string): string => name.slice(PREFIX.length);

/** The code of a goal's figure: the same figure has the same one in every table. */
export const codeOf = (goal: Goal): string => (isCustomName(goal.name) ? codeOfName(goal.name) : encodeFigure(goal.cells));
/** That of its shape, which its solutions go by. */
export const shapeCodeOf = (goal: Goal): string => shapeCode(codeOf(goal));

export const cleanTitle = (title: string | null | undefined): string => (title ?? "").replace(/\s+/g, " ").trim().slice(0, TITLE_MAX);

/** The figure as a goal of the game, or null if it is not a whole one. */
export function toGoal({ title, code, solution }: CustomFigure): Goal | null {
  const cells = decodeFigure(code);
  if (cells?.length !== CUBES) return null;
  return { name: goalName(code), title: cleanTitle(title) || "Figura", custom: true, level: 1000, solutions: 0, cells, solution };
}

/** The player's figures for the game: the ones kept here, and the one of a link (?goal=mia-...&title=...). */
export function customGoals(search: string): Goal[] {
  const list = loadFigures(), q = new URLSearchParams(search), asked = q.get("goal");
  if (asked && isCustomName(asked) && !list.some((f) => goalName(f.code) === asked))
    list.push({ title: q.get("title") ?? "", code: codeOfName(asked), solution: null });
  return list.map(toGoal).filter((g): g is Goal => !!g);
}

/** The print of the figure with this code: that of the address when it is its figure (?goal=...&print=...), else the one kept here; "" for none. */
export function printFor(code: string, goal: string, search: string): string {
  const q = new URLSearchParams(search), asked = q.get("goal"), print = q.get("print");
  if (print !== null && asked && (asked === goal || asked === goalName(code))) return print;
  return loadFigures().find((f) => f.code === code)?.print ?? "";
}

// ---------------------------------------------------------------- kept in this browser

const KEY = "kuedro.figures";

export function loadFigures(): CustomFigure[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((f) => f && typeof f.code === "string" && typeof f.title === "string") : [];
  } catch { return []; }
}
/** False when the browser does not let the page keep anything. */
function store(list: CustomFigure[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}
/** Keeps a figure, in the place of the one with this code (its own, or the one it had before). */
export function saveFigure(fig: CustomFigure, place = fig.code): boolean {
  const list = loadFigures().filter((f) => f.code !== fig.code || f.code === place);
  const at = list.findIndex((f) => f.code === place);
  list.splice(at < 0 ? list.length : at, 1, fig);
  return store(list);
}
/** The server has this figure, by this name and code (`given`): not to be sent again. */
export function markSent(code: string, title: string, given = code): boolean {
  return store(loadFigures().filter((f) => f.code !== given || given === code).map((f) => {
    if (f.code !== code) return f;
    const { fresh, replaces, ...kept } = f;
    return { ...kept, title, code: given, sent: true };
  }));
}
/** The server has this print of the figure. */
export const markPrintSent = (code: string, print: string): boolean => store(loadFigures().map((f) => (f.code === code ? { ...f, printSent: print } : f)));
export const deleteFigure = (code: string): boolean => store(loadFigures().filter((f) => f.code !== code));
/** A title no figure has yet: «Figura 1», «Figura 2»... used: the ones of the others. */
export function freeTitle(used: Set<string>): string {
  let n = 1;
  while (used.has(`Figura ${n}`)) n++;
  return `Figura ${n}`;
}
/** This title, or «Titolo (2)», «Titolo (3)»... when another figure has it: the solutions go by the name of their figure. */
export function uniqueTitle(title: string, used: Set<string>): string {
  let name = title;
  for (let n = 2; used.has(name); n++) {
    const end = ` (${n})`;
    name = title.slice(0, TITLE_MAX - end.length) + end;
  }
  return name;
}
