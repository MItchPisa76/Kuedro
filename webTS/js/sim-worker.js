import { simulatedTries } from "./player-sim.js?v=9f06a56ec3";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
