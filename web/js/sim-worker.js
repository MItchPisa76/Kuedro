import { simulatedTries } from "./player-sim.js?v=620d5429c3";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
