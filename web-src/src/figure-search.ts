// What «Trova le soluzioni» searches of a figure: the places of the 12 pieces that are not the jolly (cover-search.ts leaves
// the jolly for last), and what the numbers of the rows stand for.
import { CoverSearch, pathOf } from "./cover-search.js";
import { Game, partialProblem, type Cell, type PartialRow } from "./game.js";
import { LEVEL } from "./level-data.js";

const PIECES = { ...LEVEL, jollyForms: [] };

/** A piece in its place. */
export interface Piece { name: string; cells: Cell[] }
/** columns, names: the cells each row covers, by their place in the figure, and its piece; piece: what a row stands for. */
export interface FigureSearch { search: CoverSearch; rows: number[][]; meta: PartialRow[]; columns: number[][]; names: string[]; piece: (row: number) => Piece }
/** cells: of the figure; the column of a cell is its place there. */
export function searchOf(cells: Cell[]): FigureSearch {
  const { rows, meta } = partialProblem(new Game(PIECES, { name: "", level: 0, solutions: 0, cells, solution: null }), []);
  const at = new Map(cells.map((c, i) => [c.join(), i]));
  const near = cells.map((c) => [0, 1, 2].flatMap((axis) => [-1, 1].map((d) => at.get(c.map((v, i) => (i === axis ? v + d : v)).join())))
    .filter((i) => i !== undefined));
  const columns = rows.map((row) => row.filter((c) => c < cells.length)); // the pieces' own columns come after
  const names = meta.map(({ pi }) => PIECES.pieces[pi].name);
  const piece = (row: number) => ({ name: names[row], cells: columns[row].map((c) => cells[c]) });
  return { search: new CoverSearch({ rows, cells: cells.length, pieces: PIECES.pieces.length, near }), rows, meta, columns, names, piece };
}
/** The pieces a range of the search begins with (its prefix, cover-search.ts); null if they are not places of this figure. */
export function piecesOf({ rows, piece }: FigureSearch, prefix: string): Piece[] | null {
  const path = pathOf(prefix);
  return path.every((row) => row in rows) ? path.map(piece) : null;
}
