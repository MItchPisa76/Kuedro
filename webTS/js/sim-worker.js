import { simulatedTries } from "./player-sim.js?v=4797c20308";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
