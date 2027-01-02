import { simulatedTries } from "./player-sim.js?v=f35da1c0c8";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
