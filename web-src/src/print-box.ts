// The controls to choose a print (face-print.ts): the sides of the figure, and the logo or a text. Used by build.html and by ⚙.
import { $ } from "./dom.js";
import { SIDES, SIDE_NAMES, PRINT_TEXT_MAX, decodePrint, encodePrint, type FacePrint } from "./face-print.js";
import { t } from "./i18n.js";

/** The ids of the elements, and the classes of a side's button and of a chosen one. */
export interface PrintBoxParts { sides: string; what: string; text: string; button: string; on: string }
/** Makes them work; changed: the player chose something. */
export function createPrintBox(parts: PrintBoxParts, changed: () => void) {
  const print: FacePrint = { sides: [], text: "", places: {} };
  const what = $<HTMLSelectElement>(parts.what), text = $<HTMLInputElement>(parts.text);
  text.maxLength = PRINT_TEXT_MAX;
  const chips = SIDE_NAMES.map((side) => {
    const b = document.createElement("button");
    b.className = parts.button;
    b.dataset.side = side;
    b.textContent = t(SIDES[side].label);
    b.addEventListener("click", () => {
      print.sides = print.sides.includes(side) ? print.sides.filter((s) => s !== side) : [...print.sides, side];
      show();
      changed();
    });
    return b;
  });
  $(parts.sides).append(...chips);
  function show() {
    for (const b of chips) {
      const on = print.sides.some((s) => s === b.dataset.side);
      b.classList.toggle(parts.on, on);
      b.setAttribute("aria-pressed", String(on));
    }
    text.hidden = what.value !== "text";
  }
  const readText = () => { print.text = what.value === "text" ? text.value : ""; show(); changed(); };
  what.addEventListener("change", () => { readText(); if (!text.hidden) text.focus(); });
  text.addEventListener("input", readText);
  show();
  return {
    /** The choice as it is: print-pads.ts changes its places. */
    print,
    /** The choice as a code (face-print.ts), "" for no print. */
    code: () => encodePrint(print),
    set(code: string | undefined) {
      const { sides, text: words, places } = decodePrint(code) ?? { sides: [], text: "", places: {} };
      Object.assign(print, { sides, text: words, places });
      what.value = words ? "text" : "logo";
      text.value = words;
      show();
    },
  };
}
