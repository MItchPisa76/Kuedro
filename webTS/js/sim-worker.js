import { simulatedTries } from "./player-sim.js?v=be4c9cdc71";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
