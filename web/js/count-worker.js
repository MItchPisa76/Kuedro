// Counts the solutions still possible, away from the page so the game stays smooth.
// Message in: CountRequest. Messages out: CountAnswer, the last one with done: true.
import { countCovers } from "./game.js?v=68a728df57";
// this file runs in a worker: `self` is its global scope, not a window
const worker = self;
worker.onmessage = (e) => {
    const { id, rows, ncol, maxNodes, limit, keep, all } = e.data;
    const found = all ? [] : null;
    const news = () => (found ? { found: found.splice(0) } : {});
    const res = countCovers(rows, ncol, {
        maxNodes,
        keep: !!keep,
        limit: limit || Infinity,
        all: found,
        onProgress: (count) => worker.postMessage({ id, count, done: false, ...news() }),
    });
    worker.postMessage({ id, count: res.count, done: true, complete: res.complete, first: res.first, ...news() });
};
