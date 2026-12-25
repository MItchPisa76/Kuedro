// The worker of «Trova le soluzioni» (solutions-search.ts): it runs one part of the search at a time, for a while.
import { Game, partialProblem } from "./game.js?v=3f98eeb322";
import { LEVEL } from "./level-data.js?v=3f98eeb322";
import { decodeFigure } from "./figures.js?v=3f98eeb322";
import { CoverSearch, pathOf, pathText } from "./cover-search.js?v=3f98eeb322";
import { createCounter, noTally } from "./solution-tally.js?v=3f98eeb322";
/** Milliseconds between two looks. */
const LOOK_EVERY = 150;
const worker = self;
/** What is needed to search a figure: the rows of the exact cover (partialProblem) and what each one stands for. */
function open(code) {
    const cells = decodeFigure(code);
    const game = new Game(LEVEL, { name: "", level: 0, solutions: 0, cells, solution: null });
    const { rows, ncol, meta } = partialProblem(game, []);
    const names = meta.map(({ pi }) => (game.pieces[pi].isJolly ? "J" : game.pieces[pi].name));
    const columns = game.targetCells; // the column of a cell is its place here; the pieces' own columns come after
    const cellsOf = rows.map((row) => row.filter((c) => c < columns.length));
    return {
        search: new CoverSearch(rows, ncol),
        count: createCounter(columns),
        placed: (row) => ({ name: names[row], cells: cellsOf[row].map((c) => columns[c]) }),
        /** The letters of a solution, as the server keeps it (figures.ts solutionOf). */
        text: (path) => {
            const letters = [];
            for (const row of path)
                for (const c of cellsOf[row])
                    letters[c] = names[row];
            return letters.join("");
        },
    };
}
let job = null;
worker.onmessage = ({ data }) => {
    if (data.type === "open") {
        job = open(data.code);
        worker.postMessage({ type: "plan", plan: job.search.plan().map(pathText) });
        return;
    }
    if (data.type === "split") {
        const cut = job.search.split(pathOf(data.prefix), pathOf(data.at));
        const parts = cut?.parts.map((p) => ({ prefix: pathText(p.prefix), at: p.at && pathText(p.at), share: Math.min(1, p.share) }));
        worker.postMessage({ type: "split", split: cut && { weight: cut.weight, parts: parts } });
        return;
    }
    const { search, count, placed, text } = job, solutions = [], tally = noTally();
    const start = performance.now();
    let looked = 0, steps = 0;
    const end = search.run({
        prefix: pathOf(data.prefix), at: data.at === null ? null : pathOf(data.at),
        onSolution: (path) => solutions.push(text(path)),
        pause: (tries, nodes) => {
            const now = performance.now();
            if (data.watch && now - looked > LOOK_EVERY) {
                worker.postMessage({ type: "look", placed: tries.map(({ row, nth, of }) => ({ ...placed(row), nth, of })), nodes: nodes - steps });
                looked = now;
                steps = nodes;
            }
            return now - start > data.ms;
        },
    });
    for (const s of solutions)
        count(s, tally);
    worker.postMessage({ type: "end", at: end.at && pathText(end.at), share: end.share, nodes: end.nodes, solutions, tally });
};
