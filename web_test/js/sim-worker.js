import { simulatedTries } from "./player-sim.js?v=6295334295";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
