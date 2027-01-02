import { simulatedTries } from "./player-sim.js?v=e06e55ac1d";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
