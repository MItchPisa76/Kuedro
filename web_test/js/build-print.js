// The box «Serigrafia» of build.html: the sides of the figure to print on, and the logo or a text.
import { $ } from "./dom.js?v=6641365ecc";
import { SIDES, SIDE_NAMES, PRINT_TEXT_MAX, decodePrint, encodePrint } from "./face-print.js?v=6641365ecc";
/** The box; changed: the player chose something. */
export function createPrintBox(changed) {
    const print = { sides: [], text: "" };
    const what = $("printWhat"), text = $("printText");
    text.maxLength = PRINT_TEXT_MAX;
    const chips = SIDE_NAMES.map((side) => {
        const b = document.createElement("button");
        b.className = "chip";
        b.dataset.side = side;
        b.textContent = SIDES[side].label;
        b.addEventListener("click", () => {
            print.sides = print.sides.includes(side) ? print.sides.filter((s) => s !== side) : [...print.sides, side];
            show();
            changed();
        });
        return b;
    });
    $("printSides").append(...chips);
    function show() {
        for (const b of chips) {
            const on = print.sides.some((s) => s === b.dataset.side);
            b.classList.toggle("sel", on);
            b.setAttribute("aria-pressed", String(on));
        }
        text.hidden = what.value !== "text";
    }
    const readText = () => { print.text = what.value === "text" ? text.value : ""; show(); changed(); };
    what.addEventListener("change", () => { readText(); if (!text.hidden)
        text.focus(); });
    text.addEventListener("input", readText);
    show();
    return {
        /** The choice as a code (face-print.ts), "" for no print. */
        code: () => encodePrint(print),
        set(code) {
            const { sides, text: words } = decodePrint(code) ?? { sides: [], text: "" };
            Object.assign(print, { sides, text: words });
            what.value = words ? "text" : "logo";
            text.value = words;
            show();
        },
    };
}
