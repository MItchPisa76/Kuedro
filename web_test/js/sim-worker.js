import { simulatedTries } from "./player-sim.js?v=bd2cdd904b";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
