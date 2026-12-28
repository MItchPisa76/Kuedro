// What is inside a range of a search, for the page /stats: its solutions one after the other, and where there are none the try that
// got furthest. Nothing is asked to the server: the same search is run again here, by the worker of «Trova le soluzioni», a
// short go at a time, so that the range wanted can change at any moment. What was found is kept.
import { decodeFigure, solutionOf } from "./figures.js?v=666435aff5";
import { isJollys } from "./jolly-shapes.js?v=666435aff5";
import { openWorker } from "./solutions-search.js?v=666435aff5";
/** Milliseconds: a go of the worker, and how long to look for one more solution before giving up. */
const GO = 60, PATIENCE = 8000;
/** changed: something new is known of the range wanted. */
export function createExplorer(code, changed, worker = openWorker(code, () => { })) {
    const cells = decodeFigure(code), known = new Map();
    let wanted = null, busy = false, closed = false;
    async function work() {
        if (busy)
            return;
        busy = true;
        try {
            while (wanted && !closed) {
                const target = wanted, s = known.get(target.prefix);
                if (s.finished || s.solutions.length >= target.solutions)
                    break;
                if ((s.gaveUp = target.spent >= PATIENCE)) {
                    changed();
                    break;
                }
                const end = await worker.run({ prefix: target.prefix, at: s.at }, 1, true, null, GO);
                if (closed)
                    return;
                target.spent += GO;
                s.at = end.at;
                s.finished = end.at === null;
                const before = s.solutions.length;
                if (end.deepest.length > s.deepest.length)
                    s.deepest = end.deepest;
                for (const { text, jolly } of end.solutions)
                    if (isJollys(jolly))
                        s.solutions.push(Object.entries(solutionOf(text, cells)).map(([name, its]) => ({ name, cells: its })));
                if (s.solutions.length > before)
                    target.spent = 0;
                if (wanted === target)
                    changed();
            }
        }
        catch {
            wanted = null;
        } // the worker did not start: the pieces of the range are shown all the same
        busy = false;
    }
    return {
        /** Looks in this range until so many of its solutions are known; the range wanted before is left where it is. */
        want(prefix, solutions = 1) {
            if (wanted?.prefix === prefix && wanted.solutions === solutions && !known.get(prefix).gaveUp)
                return;
            if (!known.has(prefix))
                known.set(prefix, { solutions: [], deepest: [], finished: false, gaveUp: false, at: null });
            known.get(prefix).gaveUp = false;
            wanted = { prefix, solutions, spent: 0 };
            void work();
        },
        /** Stops looking. */
        rest() { wanted = null; },
        of: (prefix) => known.get(prefix),
        close() { closed = true; worker.close(); },
    };
}
