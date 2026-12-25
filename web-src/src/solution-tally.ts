// The statistics of the solutions found by «Trova le soluzioni»: how many there are, and how many are really different.
// A symmetric piece never makes the same solution twice: partialProblem (game.ts) keeps one placement for each set of
// cells. Two solutions can still look the same in the wood when
// - the jolly has the shape of another piece: the two can be swapped, and only the names change;
// - the figure looks the same when turned: a solution turned with it is another one.
// Each solution is judged on its own (is it the first, in alphabetical order, of the ones alike?), so that the counts
// of many computers just add up, without keeping the solutions. The count is exact once all of them were found.
import { ROTATIONS, type Cell } from "./game.js";
import { LEVEL } from "./level-data.js";

export interface Tally {
  found: number;
  /** of these, how many have the jolly in the shape of another piece */
  twins: number;
  /** different, a jolly swapped with a piece like it not being a difference */
  different: number;
  /** different also when the figure is turned */
  shapes: number;
}
export const noTally = (): Tally => ({ found: 0, twins: 0, different: 0, shapes: 0 });
export function addTally(to: Tally, more: Tally, sign = 1): void {
  for (const k of ["found", "twins", "different", "shapes"] as const) to[k] += sign * more[k];
}

const turn = (m: readonly number[], c: Cell): Cell => [0, 1, 2].map((i) => m[i * 3] * c[0] + m[i * 3 + 1] * c[1] + m[i * 3 + 2] * c[2]) as Cell;
/** Cells turned and moved to begin at 0, in the order given. */
function turned(m: readonly number[], cells: Cell[]): string[] {
  const all = cells.map((c) => turn(m, c)), low = [0, 1, 2].map((i) => Math.min(...all.map((c) => c[i])));
  return all.map((c) => c.map((v, i) => v - low[i]).join());
}
/** The same text for the same shape, however it is turned. */
const shapeOf = (cells: Cell[]) => ROTATIONS.map((m) => turned(m, cells).sort().join("|")).sort()[0];

const JOLLY = "J";
const pieceOfShape = new Map(LEVEL.pieces.filter((p) => !p.isJolly).map((p) => [shapeOf(p.cells), p.name]));

/** Counts the solutions (texts: a letter for each of `cells`) of a figure into a tally. */
export function createCounter(cells: Cell[]): (text: string, into: Tally) => void {
  const at = new Map(turned(ROTATIONS[0], cells).map((k, i) => [k, i]));
  // the turns that leave the figure as it is: where each cell goes
  const same = ROTATIONS.map((m) => turned(m, cells).map((k) => at.get(k) ?? -1)).filter((to) => !to.includes(-1));
  const names = new Map<string, string | null>(); // the piece the jolly looks like, by its cells
  const twinOf = (text: string) => {
    const its: number[] = [];
    for (let i = text.indexOf(JOLLY); i >= 0; i = text.indexOf(JOLLY, i + 1)) its.push(i);
    const key = its.join();
    let name = names.get(key);
    if (name === undefined) names.set(key, name = pieceOfShape.get(shapeOf(its.map((i) => cells[i]))) ?? null);
    return name;
  };
  /** Whether a text comes before `text` when the figure is turned. */
  const comesFirst = (other: string, text: string) => same.some((to) => {
    const t: string[] = [];
    to.forEach((j, i) => { t[j] = other[i]; });
    return t.join("") < text;
  });
  return (text, into) => {
    const twin = twinOf(text);
    const swapped = twin && [...text].map((n) => (n === JOLLY ? twin : n === twin ? JOLLY : n)).join("");
    into.found++;
    if (twin) into.twins++;
    if (swapped && swapped < text) return;
    into.different++;
    if (same.length > 1 && (comesFirst(text, text) || (swapped && comesFirst(swapped, text)))) return;
    into.shapes++;
  };
}
