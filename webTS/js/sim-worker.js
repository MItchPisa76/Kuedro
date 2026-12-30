import { simulatedTries } from "./player-sim.js?v=0e8ad705a5";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
