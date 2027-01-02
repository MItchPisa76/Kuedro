import { simulatedTries } from "./player-sim.js?v=5dab63fc0a";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
