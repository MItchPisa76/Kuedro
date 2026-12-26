// The shape of the 5 cells left to the jolly in a solution of «Trova le soluzioni». The search takes any 5 cells joined
// together (cover-search.ts), also in a shape the jolly does not have: those solutions are kept with the name of the
// shape (column jollyId of solutionsNT), counted on their own and not played. When the jolly gets one of these shapes, it
// moves from OTHERS to LEVEL.jollyForms with the same name, and its solutions count: nothing has to be searched again.
import { ROTATIONS, type Cell } from "./game.js";
import { LEVEL } from "./level-data.js";

/** The shapes the jolly does not have: flat as the pieces F, T, X and Y, and the others. With LEVEL.jollyForms they are all there are. */
export const OTHERS: { name: string; cells: Cell[] }[] = [
  { name: "MF", cells: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 2], [0, 2, 1]] },
  { name: "MT", cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 1, 1], [0, 2, 1]] },
  { name: "MX", cells: [[0, 0, 1], [0, 1, 0], [0, 1, 1], [0, 1, 2], [0, 2, 1]] },
  { name: "MY", cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 0, 3], [0, 1, 1]] },
  { name: "E3D1", cells: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [1, 1, 1], [1, 1, 2]] },
  { name: "E3D2", cells: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 2], [1, 0, 1]] },
  { name: "E3D3", cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 1, 0], [1, 0, 1]] },
  { name: "E3D4", cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 1, 1], [1, 1, 1]] },
  { name: "E3D5", cells: [[0, 0, 0], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 2, 0]] },
  { name: "E3D6", cells: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 0, 2]] },
  { name: "E3D7", cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 1, 1], [1, 0, 0]] },
  { name: "E3D8", cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 1, 0], [1, 0, 0]] },
  { name: "E3D9", cells: [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 1, 1], [1, 0, 1]] },
];
const otherNames = new Set(OTHERS.map((o) => o.name));
/** Whether the jolly has the shape of this name. A solution kept without a name is from when only its own were searched. */
export const isJollys = (name: string): boolean => !otherNames.has(name);
/** The same in SQL, for the rows of solutionsNT. */
export const JOLLYS_SQL = `COALESCE(jollyId, '') NOT IN (${OTHERS.map((o) => `'${o.name}'`).join(", ")})`;

const turn = (m: readonly number[], c: Cell): Cell => [0, 1, 2].map((i) => m[i * 3] * c[0] + m[i * 3 + 1] * c[1] + m[i * 3 + 2] * c[2]) as Cell;
/** Cells turned and moved to begin at 0, in the order given. */
export function turned(m: readonly number[], cells: Cell[]): string[] {
  const all = cells.map((c) => turn(m, c)), low = [0, 1, 2].map((i) => Math.min(...all.map((c) => c[i])));
  return all.map((c) => c.map((v, i) => v - low[i]).join());
}
/** The same text for the same shape, however it is turned. */
export const shapeOf = (cells: Cell[]) => ROTATIONS.map((m) => turned(m, cells).sort().join("|")).sort()[0];

const nameOf = new Map([...(LEVEL.jollyForms ?? []), ...OTHERS].map((f) => [shapeOf(f.cells), f.name]));

/** What the jolly's cells are in a solution (a letter for each of `cells`), by `names` (shapeOf -> name); null if not there. */
export function jollyReader<T>(cells: Cell[], names: Map<string, T>): (text: string) => T | null {
  const known = new Map<string, T | null>();
  return (text) => {
    const its: number[] = [];
    for (let i = text.indexOf("J"); i >= 0; i = text.indexOf("J", i + 1)) its.push(i);
    const key = its.join();
    let name = known.get(key);
    if (name === undefined) known.set(key, name = names.get(shapeOf(its.map((i) => cells[i]))) ?? null);
    return name;
  };
}
/** The name of the shape of the jolly in a solution of the figure. */
export function jollyNamer(cells: Cell[]): (text: string) => string {
  const read = jollyReader(cells, nameOf);
  return (text) => read(text) ?? "";
}
