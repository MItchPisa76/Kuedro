// What «Trova le soluzioni» searches of a figure: the places of the 12 pieces that are not the jolly (cover-search.ts leaves
// the jolly for last), and what the numbers of the rows stand for.
import { CoverSearch } from "./cover-search.js?v=2c80a50e1f";
import { Game, partialProblem } from "./game.js?v=2c80a50e1f";
import { LEVEL } from "./level-data.js?v=2c80a50e1f";
const PIECES = { ...LEVEL, jollyForms: [] };
/** cells: of the figure; the column of a cell is its place there. */
export function searchOf(cells) {
    const { rows, meta } = partialProblem(new Game(PIECES, { name: "", level: 0, solutions: 0, cells, solution: null }), []);
    const at = new Map(cells.map((c, i) => [c.join(), i]));
    const near = cells.map((c) => [0, 1, 2].flatMap((axis) => [-1, 1].map((d) => at.get(c.map((v, i) => (i === axis ? v + d : v)).join())))
        .filter((i) => i !== undefined));
    return { search: new CoverSearch({ rows, cells: cells.length, pieces: PIECES.pieces.length, near }), rows, meta };
}
