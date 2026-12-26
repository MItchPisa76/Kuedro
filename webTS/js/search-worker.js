import { LEVEL } from "./level-data.js?v=87f131f3b9";
import { decodeFigure } from "./figures.js?v=87f131f3b9";
import { pathOf, pathText } from "./cover-search.js?v=87f131f3b9";
import { searchOf } from "./figure-search.js?v=87f131f3b9";
import { createCounter, noTally } from "./solution-tally.js?v=87f131f3b9";
/** Milliseconds between two looks. */
const LOOK_EVERY = 150;
const worker = self;
/** What is needed to search a figure: its search and what each row stands for. */
function open(code) {
    const columns = decodeFigure(code), search = searchOf(LEVEL, columns), { rows, meta } = search;
    const names = meta.map(({ pi }) => LEVEL.pieces[pi]?.name ?? "J");
    // the column of a cell is its place here; the pieces' own columns come after
    const cellsOf = rows.map((row) => row.filter((c) => c < columns.length));
    return {
        search,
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
        worker.postMessage({ type: "plans", plans: job.search.plans().map((parts) => parts.map(pathText)) });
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
