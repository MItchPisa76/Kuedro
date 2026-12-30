import { simulatedTries } from "./player-sim.js?v=f18afb2b84";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
