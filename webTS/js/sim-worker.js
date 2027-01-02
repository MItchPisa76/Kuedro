import { simulatedTries } from "./player-sim.js?v=8d0ab6bdea";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
