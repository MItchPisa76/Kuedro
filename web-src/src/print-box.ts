// The simple controls to choose a print (face-print.ts): the sides of the figure, and the same logo or text on each. Used by
// viewer.html and by ⚙. build.html has more: print-editor.ts.
import { $ } from "./dom.js";
import { SIDES, SIDE_NAMES, PRINT_TEXT_MAX, decodePrint, encodePrint, newPrint, printsOn, type FacePrint, type Side } from "./face-print.js";
import { t } from "./i18n.js";

/** A button for each side in `holder`; pressed: one was. The answer shows which are chosen. */
export function sideButtons(holder: HTMLElement, look: { button: string; on: string }, pressed: (side: Side) => void): (chosen: (side: Side) => boolean) => void {
  const buttons = SIDE_NAMES.map((side) => {
    const b = document.createElement("button");
    b.className = look.button;
    b.dataset.side = side;
    b.textContent = t(SIDES[side].label);
    b.addEventListener("click", () => pressed(side));
    return { side, b };
  });
  holder.append(...buttons.map(({ b }) => b));
  return (chosen) => {
    for (const { side, b } of buttons) {
      b.classList.toggle(look.on, chosen(side));
      b.setAttribute("aria-pressed", String(chosen(side)));
    }
  };
}

const MIXED = "mixed";
/** The ids of the elements, and the classes of a side's button and of a chosen one. */
export interface PrintBoxParts { sides: string; what: string; text: string; button: string; on: string }
/** Makes them work; changed: the player chose something. */
export function createPrintBox(parts: PrintBoxParts, changed: () => void) {
  let prints: FacePrint = [];
  const what = $<HTMLSelectElement>(parts.what), text = $<HTMLInputElement>(parts.text);
  text.maxLength = PRINT_TEXT_MAX;
  // a print made in build.html, with images or several pictures: kept as it is until another is chosen
  const mixed = new Option(t("Disegni vari"), MIXED);
  mixed.hidden = true;
  what.append(mixed);
  const words = () => (what.value === "text" ? text.value : "");
  const mark = sideButtons($(parts.sides), parts, (side) => {
    prints = printsOn(prints, side).length ? prints.filter((p) => p.side !== side) : [...prints, newPrint(side, { text: words() })];
    show();
    changed();
  });
  function show() {
    mark((side) => printsOn(prints, side).length > 0);
    text.hidden = what.value !== "text";
  }
  /** The logo or the text chosen, one on each side, where the first one there was. */
  const read = () => {
    if (what.value !== MIXED) prints = SIDE_NAMES.flatMap((side) => printsOn(prints, side).slice(0, 1)).map((p) => ({ ...p, image: "", text: words() }));
    show();
    changed();
  };
  what.addEventListener("change", () => { read(); if (!text.hidden) text.focus(); });
  text.addEventListener("input", read);
  show();
  return {
    /** The choice as a code (face-print.ts), "" for no print. */
    code: () => encodePrint(prints),
    set(code: string | undefined) {
      prints = decodePrint(code) ?? [];
      const [first] = prints, same = prints.every((p) => !p.image && p.text === first.text && printsOn(prints, p.side).length === 1);
      mixed.hidden = same;
      what.value = !same ? MIXED : first?.text ? "text" : "logo";
      text.value = same ? first?.text ?? "" : "";
      show();
    },
  };
}
