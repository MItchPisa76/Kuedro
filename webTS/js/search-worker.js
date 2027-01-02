// The worker of «Trova le soluzioni» (solutions-search.ts): it runs one part of the search at a time, for a while.
import { decodeFigure } from "./figures.js?v=c40791fb63";
import { pathOf, pathText } from "./cover-search.js?v=c40791fb63";
import { searchOf } from "./figure-search.js?v=c40791fb63";
import { isJollys, jollyNamer } from "./jolly-shapes.js?v=c40791fb63";
import { createCounter, noTally } from "./solution-tally.js?v=c40791fb63";
const worker = self;
/** What is needed to search a figure: its search and what each row stands for. */
function open(code) {
    const cells = decodeFigure(code), { search, columns, names, piece } = searchOf(cells);
    return {
        search,
        count: createCounter(cells),
        jolly: jollyNamer(cells),
        piece,
        /** The letters of a solution, as the server keeps it (figures.ts solutionOf). */
        text: (path) => {
            const letters = Array(cells.length).fill("J"); // what is left is the jolly
            for (const row of path)
                for (const c of columns[row])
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
    const { search, count, jolly, piece, text } = job, solutions = [], tally = noTally();
    const start = performance.now();
    const prefix = pathOf(data.prefix), { looks } = data;
    let next = looks ? start + looks.wait : Infinity;
    const end = search.run({
        prefix, at: data.at === null ? null : pathOf(data.at),
        onSolution: (path) => { const found = text(path); const shape = jolly(found); solutions.push({ text: found, jolly: shape }); return data.one && isJollys(shape); },
        pause: (nodes, tries) => {
            const now = performance.now();
            if (looks && now >= next) {
                worker.postMessage({ type: "look", look: { placed: tries().map(({ row, nth, of }) => ({ ...piece(row), nth, of })), fixed: prefix.length, nodes } });
                next = now + looks.every;
            }
            return now - start > data.ms || solutions.length >= data.most;
        },
    });
    for (const s of solutions)
        if (isJollys(s.jolly))
            count(s.text, tally);
    worker.postMessage({ type: "end", at: end.at && pathText(end.at), share: end.share, nodes: end.nodes, solutions, tally, deepest: end.deepest.map(piece) });
};
