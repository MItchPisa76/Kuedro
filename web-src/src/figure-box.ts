// The box beside the first chart of /stats: the chosen figure in 3D and, for a point of the way of the search, the pieces of its
// combination. A combination is a range: the first pieces, already in their places, that all its solutions have in common. The
// rest of the picture, see-through, is one of its solutions, or the try that got furthest (range-explorer.ts).
import { SEARCH_VERSION } from "./cover-search.js";
import { $ } from "./dom.js";
import { piecesOf, searchOf, type FigureSearch, type Piece } from "./figure-search.js";
import { createFigureView, type FigureView } from "./figure-view.js";
import { decodeFigure } from "./figures.js";
import type { Cell } from "./game.js";
import { pieceCss } from "./placed-pieces.js";
import { createExplorer, type Explored, type Explorer } from "./range-explorer.js";
import type { Range } from "./search-stats.js";

/** ordered: the ranges in the order of the search; at: the place there of the one to show; where: its point of the way, in words. */
export interface Combination { ordered: Range[]; at: number; where: string }

const PIECES = 13;
const number = (n: number): string => n.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions);
/** What a range gave, in words. */
export function rangeText({ ordered, at }: Combination): string {
  const { found, done, share } = ordered[at], solutions = `${number(found)} ${found === 1 ? "soluzione" : "soluzioni"}`;
  return `Range ${number(at + 1)} di ${number(ordered.length)}: `
    + (done ? found ? solutions : "nessuna soluzione" : `${share || found ? `${solutions} finora` : "ancora da esplorare"}`);
}

/** What is known of the shape of the figure: its code (figures.ts), or why there is none. */
export type Shape = { code: string } | "waiting" | "failed" | "absent";
const NO_SHAPE = {
  waiting: "Chiedo la forma della figura al server…",
  failed: "Il server non ha dato la forma della figura: riprova con «Aggiorna».",
  absent: "Questa figura non è più nella tabella goalsNT: forse ha cambiato nome.",
};
const LOST = "Il browser ha smesso di disegnare in 3D: ricarica la pagina.";

/** Whether the search found nothing there: what it left to look at is only how far one gets. */
const isEmpty = ({ done, found }: Range): boolean => done && !found;
/** What is shown after the pieces of the range, in words. fixed: how many these are; nth: the solution, from 0. */
export function insideText(range: Range, inside: Explored | undefined, fixed: number, nth: number): string {
  if (!inside) return "";
  const { solutions, deepest, finished, gaveUp } = inside, waiting = !finished && !gaveUp;
  if (finished && !solutions.length && deepest.length <= fixed) return "Con questi pezzi resta un buco che nessun altro può riempire.";
  const far = deepest.length ? `il tentativo che arriva più avanti mette ${deepest.length} pezzi su ${PIECES}` : "";
  if (isEmpty(range)) return far && `${waiting ? "Finora i" : "I"}${far.slice(1)}.`;
  if (solutions[nth]) return `In trasparenza: soluzione ${number(nth + 1)}${range.done ? ` di ${number(Math.max(range.found, solutions.length))}` : ""}.`;
  if (waiting) return nth ? "Cerco la prossima soluzione…" : "Cerco una soluzione…";
  return finished ? `Nessun'altra soluzione qui${nth || !far ? "" : `: ${far}`}.` : `Non l'ho trovata in pochi secondi${far ? `: ${far}` : ""}.`;
}

export function createFigureBox() {
  const note = $("figureNote"), steps = $("figureSteps"), before = $<HTMLButtonElement>("solutionBefore"), after = $<HTMLButtonElement>("solutionAfter");
  let explorer: Explorer | null = null, now: Combination | null = null, nth = 0; // what is shown, and which of its solutions
  let lost = false, cells: Cell[] | null = null, search: FigureSearch | null = null;
  let title = "", missing = "", readable = false, opened = "", pinned: Combination | null = null;
  const view: FigureView = createFigureView($<HTMLCanvasElement>("view"), (now) => { lost = now; tellMissing(); });
  /** Over the picture, why there is none: never an empty box. */
  function tellMissing(): void { $("figureMissing").textContent = missing || (lost ? LOST : ""); }

  function say(head: string, ...lines: (Node | string)[]): void {
    const b = document.createElement("b");
    b.textContent = head;
    note.replaceChildren(b, ...lines);
  }
  function chip({ name }: Piece): HTMLElement {
    const span = document.createElement("span"), dot = document.createElement("i");
    dot.style.background = pieceCss(name);
    span.append(dot, name);
    return span;
  }
  const rangeOf = (c: Combination): Range => c.ordered[c.at];
  function show(c: Combination | null): void {
    if (c && c.at < 0) c = null;
    if (!c || !now || rangeOf(c) !== rangeOf(now)) nth = 0;
    now = c;
    draw();
  }
  function draw(): void {
    const c = now;
    steps.hidden = !pinned;
    if (!c) {
      explorer?.rest();
      if (cells) view.show(null);
      say(title);
      return;
    }
    const range = rangeOf(c), pieces = cells && readable ? piecesOf(search ??= searchOf(cells), range.prefix) : null;
    if (pieces) {
      explorer ??= createExplorer(opened, () => { if (now) draw(); });
      explorer.want(range.prefix, nth + 1);
    }
    const inside = pieces ? explorer!.of(range.prefix) : undefined, solutions = isEmpty(range) ? [] : inside?.solutions ?? [], solution = solutions[nth];
    // while the next solution is looked for the one before stays
    const rest = solution ?? solutions[nth - 1] ?? inside?.deepest ?? [];
    if (cells) view.show(pieces && withRest(pieces, rest), pieces?.length);
    before.disabled = !nth;
    after.disabled = !solution || (range.done && nth + 1 >= range.found) || (!!inside?.finished && nth + 1 >= solutions.length);
    const what = document.createElement("div");
    what.append(rangeText(c), document.createElement("br"), insideText(range, inside, pieces?.length ?? 0, nth));
    say(`Al ${c.where} del percorso`, ...(pieces?.length ? ["Pezzi fissi: ", ...pieces.map(chip)]
      : [pieces ? "Nessun pezzo fisso: il range comincia dalla figura vuota." : missing ? "" : "Questa ricerca è di una versione vecchia: i pezzi non si possono ricostruire."]), what);
  }

  /** The pieces of the range, then the others. */
  const withRest = (fixed: Piece[], all: Piece[]): Piece[] => [...fixed, ...all.filter((p) => !fixed.some((f) => f.name === p.name))];

  before.onclick = () => { nth--; draw(); };
  after.onclick = () => { nth++; draw(); };
  $("wholeFigure").onclick = () => { pinned = null; show(null); };
  return {
    /** The figure of a search, whole. version: of the search. */
    open(name: string, shape: Shape, version: number): void {
      const code = typeof shape === "string" ? "" : shape.code;
      title = name;
      readable = version === SEARCH_VERSION;
      pinned = null;
      if (code !== opened) {
        opened = code;
        cells = code ? decodeFigure(code) : null;
        search = null;
        explorer?.close();
        explorer = null;
        if (cells) view.open(cells);
      }
      missing = cells ? "" : NO_SHAPE[typeof shape === "string" ? shape : "failed"];
      tellMissing();
      show(null);
    },
    /** A point of the way while the pointer is there; null: it has left. */
    point(c: Combination | null): void { show(c ?? pinned); },
    /** Stays until «Figura intera», or another. */
    pin(c: Combination): void { pinned = c; show(c); },
  };
}
