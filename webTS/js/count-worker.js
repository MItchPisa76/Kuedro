// Counts the solutions still possible, away from the page so the game stays smooth.
// Message in: {id, rows, ncol, maxNodes, limit}. Messages out: {id, count, done, complete}.
import { countCovers } from "./game.js?v=b9d7868b82";
// this file runs in a worker: `self` is its global scope, not a window
const worker = self;
worker.onmessage = (e) => {
    const { id, rows, ncol, maxNodes, limit, keep } = e.data;
    const res = countCovers(rows, ncol, {
        maxNodes,
        keep: !!keep,
        limit: limit || Infinity,
        onProgress: (count) => worker.postMessage({ id, count, done: false }),
    });
    worker.postMessage({ id, count: res.count, done: true, complete: res.complete, first: res.first });
};
