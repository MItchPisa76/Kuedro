// «Quali soluzioni sono doppie, e perché» of the page /stats: the numbers of a search, one taken from the other, and an example
// drawn: a solution of the 8×8 square, the one with the jolly swapped and the one turned. Which solutions are alike is decided in solution-tally.ts;
// that the example follows its rules is tested in tests/solution-tally.test.mjs.
import { $ } from "./dom.js";
import type { SearchInfo } from "./search-stats.js";
import { TWINS, reallyDifferent } from "./solution-tally.js";

/** A solution of the 8×8 square, a letter for each cell, row by row; the jolly (J) has the shape of the piece TWIN. */
export const EXAMPLE = "JJXFFTTTJXXXFFTNJUXUFWTNJUUUWWNNVVVWWYNLVZZYYYYLVZOOPPPLZZOOPPLL", TWIN = "L";
const SIDE = 8;
export const swapped = (text: string): string => [...text].map((n) => (n === "J" ? TWIN : n === TWIN ? "J" : n)).join("");
/** A quarter turn to the right. */
export const quarter = (text: string): string => [...text].map((_, i) => text[(SIDE - 1 - (i % SIDE)) * SIDE + Math.floor(i / SIDE)]).join("");

const SVG = "http://www.w3.org/2000/svg", CELL = 20;
function svg(tag: string, attributes: Record<string, string | number>, text = ""): SVGElement {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, String(v));
  e.textContent = text;
  return e;
}
/** The square seen from above: the jolly and its twin coloured, a line around each piece. */
function drawSquare(text: string, label: string): SVGElement {
  const size = SIDE * CELL, root = svg("svg", { class: "square", viewBox: `-1 -1 ${size + 2} ${size + 2}`, role: "img", "aria-label": label });
  let edges = `M0 0H${size}V${size}H0Z`;
  [...text].forEach((n, i) => {
    const x = (i % SIDE) * CELL, y = Math.floor(i / SIDE) * CELL;
    root.append(svg("rect", { class: n === "J" ? "jolly" : n === TWIN ? "twin" : "other", x, y, width: CELL, height: CELL }),
      svg("text", { x: x + CELL / 2, y: y + CELL / 2 + 4, "text-anchor": "middle", ...(n === "J" || n === TWIN ? { class: "marked" } : {}) }, n));
    if (x && text[i - 1] !== n) edges += `M${x} ${y}v${CELL}`;
    if (y && text[i - SIDE] !== n) edges += `M${x} ${y}h${CELL}`;
  });
  root.append(svg("path", { class: "edges", d: edges }));
  return root;
}

/** Draws the example and writes what does not depend on the figure; once. */
export function drawDoubles(): void {
  $("twinNames").textContent = `${TWINS.slice(0, -1).join(", ")} o ${TWINS.at(-1)}`;
  $("exampleOne").prepend(drawSquare(EXAMPLE, "Una soluzione del quadrato, con il jolly a forma di L"));
  $("exampleSwapped").prepend(drawSquare(swapped(EXAMPLE), "La stessa, con il jolly e la L scambiati"));
  $("exampleTurned").prepend(drawSquare(quarter(EXAMPLE), "La stessa, girata di un quarto di giro"));
}

const number = (n: number): string => n.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions);
/** The count of a search, a row for each step: found, less the doubles, less the ones turned (known only at the end). */
export function showDoubles(s: SearchInfo): void {
  const { found, twins, different, shapes, finished } = s, known = found !== null && twins !== null && different !== null && shapes !== null;
  $("doublesCount").hidden = !known || !found;
  $("doublesNote").textContent = !known ? "Per questa figura i doppioni non sono stati contati: ha partecipato una versione vecchia della pagina." : !found ? "Ancora nessuna soluzione." : finished ? ""
    : "La ricerca non è finita: i doppioni sono una stima, il numero esatto si sa alla fine, e lì si contano anche le girate.";
  if (!known || !found) return;
  const real = reallyDifferent({ found, twins, different, shapes }, finished), about = finished ? "" : "circa ";
  const rows: [string, string, string][] = [
    ["Soluzioni trovate", number(found), ""],
    ["Doppioni: jolly scambiato con il pezzo uguale", `${about}− ${number(found - real)}`, "less"],
    ["Davvero diverse", about + number(real), "sum"],
  ];
  if (finished && shapes < different) rows.push(["Le stesse, ma girate", `− ${number(different - shapes)}`, "less"], ["Diverse anche girando la figura", number(shapes), "sum"]);
  else if (finished) rows.push(["Le stesse, ma girate", "0", "less"]);
  $("doublesCount").replaceChildren(...rows.map(([name, value, kind]) => {
    const row = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
    row.className = kind;
    dt.textContent = name;
    dd.textContent = value;
    row.append(dt, dd);
    return row;
  }));
}
