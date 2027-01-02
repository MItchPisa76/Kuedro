import { simulatedTries } from "./player-sim.js?v=6d8dc57471";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
