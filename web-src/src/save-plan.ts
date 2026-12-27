// What «Salva» of build.html does with the figure on the page. The figure chosen with «Seleziona» (or saved last) is the one
// being changed: saved by its own name it stays itself, even with other cubes; by another name it is a new figure and the one
// chosen stays as it is. The figures of the game never change: a copy is made. Two figures may have the same shape (clones,
// figures.ts shapeCode): it is allowed, and told. Only rules, no page (tests/save-plan.test.mjs).
import { cleanTitle, freeTitle, shapeCode, uniqueTitle } from "./figures.js";

/** A figure there is already. game: one of the game's own. */
export interface KnownFigure { code: string; title: string; game?: boolean }
export interface SaveQuestion {
  /** The code of the shape on the page. */
  shape: string;
  /** The name in the box; typed: by the player. */
  written: string;
  typed: boolean;
  /** The figure being changed, if one was chosen. */
  editing: KnownFigure | null;
  /** All those there are, the game's first. */
  figures: KnownFigure[];
}
/**
 * keep: the same figure again; change: the same with other cubes; copy: one of the game's with other cubes, so a new one;
 * new: a new figure. from: the one it was made from, that stays. alike: the others with the same shape.
 */
export interface SavePlan { is: "keep" | "change" | "copy" | "new"; code: string; title: string; from: KnownFigure | null; alike: KnownFigure[] }

const withShape = (figures: KnownFigure[], shape: string) => figures.filter((f) => shapeCode(f.code) === shape);
/** The first code of this shape no figure has. */
function freeCode(figures: KnownFigure[], shape: string): string {
  const used = new Set(figures.map((f) => f.code));
  let code = shape;
  for (let n = 2; used.has(code); n++) code = `${shape}.${n}`;
  return code;
}

export function planSave({ shape, written, typed, editing, figures }: SaveQuestion): SavePlan {
  const name = cleanTitle(written), same = withShape(figures, shape);
  // nothing chosen: with a shape there is already it is that figure, unless it was given another name
  const from = editing ?? same.find((f) => f.title === name) ?? (typed && name ? null : same[0] ?? null);
  const wanted = name || from?.title || freeTitle(new Set(figures.map((f) => f.title)));
  const others = figures.filter((f) => f.code !== from?.code), itself = !!from && wanted === from.title, moved = !!from && shapeCode(from.code) !== shape;
  const made = { from, alike: itself && !moved ? same.filter((f) => f.code !== from.code) : same };
  if (itself && !moved) return { is: "keep", code: from.code, title: wanted, ...made };
  if (itself && !from.game) return { is: "change", code: freeCode(others, shape), title: wanted, ...made };
  return { is: itself ? "copy" : "new", code: freeCode(figures, shape), title: uniqueTitle(wanted, new Set(figures.map((f) => f.title))), ...made };
}

/** «A», «B» e altre 3 */
function list(figures: KnownFigure[]): string {
  const first = figures.slice(0, 2).map((f) => `«${f.title}»`).join(", "), more = figures.length - 2;
  return first + (more > 0 ? ` e ${more === 1 ? "un'altra" : `altre ${more}`}` : "");
}
/** What «Salva» is about to do, when it is more than keeping the figure; "" otherwise. */
export function planText({ is, title, from, alike }: SavePlan): string {
  const what = {
    keep: "",
    change: `«Salva» cambia la forma di «${title}».`,
    copy: `«${from?.title}» è una figura del gioco e resta com'è: «Salva» crea la copia «${title}».`,
    new: from ? `«Salva» crea una figura nuova, «${title}»: «${from.title}» resta com'è.` : "",
  }[is];
  const warning = alike.length ? `⚠ Questa forma c'è già: ${list(alike)}.` + (is === "keep" ? "" : " Sarà un clone, con le soluzioni in comune.") : "";
  return [warning, what].filter(Boolean).join(" ");
}
