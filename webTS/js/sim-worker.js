import { simulatedTries } from "./player-sim.js?v=f55b72a0de";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
