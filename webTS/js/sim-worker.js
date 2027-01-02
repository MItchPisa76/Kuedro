import { simulatedTries } from "./player-sim.js?v=6651d9da2a";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
