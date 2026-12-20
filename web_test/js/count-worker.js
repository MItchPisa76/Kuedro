// Counts the solutions still possible, away from the page so the game stays smooth.
// Message in: {id, rows, ncol, maxNodes, limit}. Messages out: {id, count, done, complete}.
import { countCovers } from "./game.js?v=1ad2127f24";

self.onmessage = (e) => {
  const { id, rows, ncol, maxNodes, limit, keep } = e.data;
  const res = countCovers(rows, ncol, {
    maxNodes,
    keep: !!keep,
    limit: limit || Infinity,
    onProgress: (count) => self.postMessage({ id, count, done: false }),
  });
  self.postMessage({ id, count: res.count, done: true, complete: res.complete, first: res.first });
};
