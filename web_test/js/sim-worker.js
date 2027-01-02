import { simulatedTries } from "./player-sim.js?v=fbaa5058c9";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
