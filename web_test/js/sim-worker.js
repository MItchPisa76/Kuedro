import { simulatedTries } from "./player-sim.js?v=83e40ea204";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
