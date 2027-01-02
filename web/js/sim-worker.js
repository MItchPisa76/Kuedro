import { simulatedTries } from "./player-sim.js?v=966d3ed3c1";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
