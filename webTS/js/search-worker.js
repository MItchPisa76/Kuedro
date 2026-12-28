import { LEVEL } from "./level-data.js?v=a4d9031952";
import { decodeFigure } from "./figures.js?v=a4d9031952";
import { pathOf, pathText } from "./cover-search.js?v=a4d9031952";
import { searchOf } from "./figure-search.js?v=a4d9031952";
import { isJollys, jollyNamer } from "./jolly-shapes.js?v=a4d9031952";
import { createCounter, noTally } from "./solution-tally.js?v=a4d9031952";
const worker = self;
/** What is needed to search a figure: its search and what each row stands for. */
function open(code) {
    const columns = decodeFigure(code), { search, rows, meta } = searchOf(columns);
    const names = meta.map(({ pi }) => LEVEL.pieces[pi].name);
    // the column of a cell is its place here; the pieces' own columns come after
    const cellsOf = rows.map((row) => row.filter((c) => c < columns.length));
    return {
        search,
        count: createCounter(columns),
        jolly: jollyNamer(columns),
        placed: (row) => ({ name: names[row], cells: cellsOf[row].map((c) => columns[c]) }),
        /** The letters of a solution, as the server keeps it (figures.ts solutionOf). */
        text: (path) => {
            const letters = Array(columns.length).fill("J"); // what is left is the jolly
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
    const { search, count, jolly, placed, text } = job, solutions = [], tally = noTally();
    const start = performance.now();
    const prefix = pathOf(data.prefix), { looks } = data;
    let next = looks ? start + looks.wait : Infinity;
    const end = search.run({
        prefix, at: data.at === null ? null : pathOf(data.at),
        onSolution: (path) => { const found = text(path); const shape = jolly(found); solutions.push({ text: found, jolly: shape }); return data.one && isJollys(shape); },
        pause: (nodes, tries) => {
            const now = performance.now();
            if (looks && now >= next) {
                worker.postMessage({ type: "look", look: { placed: tries().map(({ row, nth, of }) => ({ ...placed(row), nth, of })), fixed: prefix.length, nodes } });
                next = now + looks.every;
            }
            return now - start > data.ms || solutions.length >= data.most;
        },
    });
    for (const s of solutions)
        if (isJollys(s.jolly))
            count(s.text, tally);
    worker.postMessage({ type: "end", at: end.at && pathText(end.at), share: end.share, nodes: end.nodes, solutions, tally });
};
