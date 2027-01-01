import { simulatedTries } from "./player-sim.js?v=d1d96d5b52";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
