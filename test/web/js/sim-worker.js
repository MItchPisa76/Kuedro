import { simulatedTries } from "./player-sim.js?v=059d0a671b";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
