import { simulatedTries } from "./player-sim.js?v=46be97f5c1";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
