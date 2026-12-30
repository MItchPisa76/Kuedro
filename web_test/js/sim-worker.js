import { simulatedTries } from "./player-sim.js?v=0ed0aa2cee";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
