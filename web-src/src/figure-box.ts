// The box beside the first chart of /stats: the chosen figure in 3D and, for a point of the way of the search, the pieces of its
// combination. A combination is a range: the first pieces, already in their places, that all its solutions have in common.
import { SEARCH_VERSION } from "./cover-search.js";
import { $ } from "./dom.js";
import { piecesOf, searchOf, type FigureSearch, type Piece } from "./figure-search.js";
import { createFigureView, type FigureView } from "./figure-view.js";
import { decodeFigure } from "./figures.js";
import type { Cell } from "./game.js";
import { pieceCss } from "./placed-pieces.js";
import type { Range } from "./search-stats.js";
import { hasWebGL } from "./webgl.js";

/** ordered: the ranges in the order of the search; at: the place there of the one to show; where: its point of the way, in words. */
export interface Combination { ordered: Range[]; at: number; where: string }

const number = (n: number): string => n.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions);
/** What a range gave, in words. */
export function rangeText({ ordered, at }: Combination): string {
  const { found, done, share } = ordered[at], solutions = `${number(found)} ${found === 1 ? "soluzione" : "soluzioni"}`;
  return `Range ${number(at + 1)} di ${number(ordered.length)}: `
    + (done ? found ? solutions : "nessuna soluzione" : `${share || found ? `${solutions} finora` : "ancora da esplorare"}`);
}

export function createFigureBox() {
  const note = $("figureNote"), whole = $<HTMLButtonElement>("wholeFigure");
  let view: FigureView | null = null, cells: Cell[] | null = null, search: FigureSearch | null = null;
  let title = "", missing = "", readable = false, opened: string | null = null, pinned: Combination | null = null;
  if (hasWebGL()) view = createFigureView($<HTMLCanvasElement>("view"));
  else $("view").hidden = true; // the words are enough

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
  function show(c: Combination | null): void {
    whole.hidden = !pinned;
    if (!c || c.at < 0) {
      if (cells) view?.show(null);
      say(title, missing);
      return;
    }
    const pieces = cells && readable ? piecesOf(search ??= searchOf(cells), c.ordered[c.at].prefix) : null;
    if (cells) view?.show(pieces);
    const what = document.createElement("div");
    what.textContent = rangeText(c);
    say(`Al ${c.where} del percorso`, ...(pieces?.length ? ["Pezzi fissi: ", ...pieces.map(chip)]
      : [pieces ? "Nessun pezzo fisso: il range comincia dalla figura vuota." : missing || "Questa ricerca è di una versione vecchia: i pezzi non si possono ricostruire."]), what);
  }

  whole.onclick = () => { pinned = null; show(null); };
  return {
    /** The figure of a search, whole. code: that of its shape, null when it is not known (asked: the server has answered). version: of the search. */
    open(name: string, code: string | null, asked: boolean, version: number): void {
      title = name;
      readable = version === SEARCH_VERSION;
      pinned = null;
      if (code !== opened) {
        opened = code;
        cells = code ? decodeFigure(code) : null;
        search = null;
        if (view) $("view").hidden = !cells;
        if (cells) view?.open(cells);
      }
      missing = cells ? "" : asked ? "La forma di questa figura non è nel database." : "Chiedo la forma al server…";
      show(null);
    },
    /** A point of the way while the pointer is there; null: it has left. */
    point(c: Combination | null): void { show(c ?? pinned); },
    /** Stays until «Figura intera», or another. */
    pin(c: Combination): void { pinned = c; show(c); },
  };
}
