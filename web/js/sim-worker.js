import { simulatedTries } from "./player-sim.js?v=479acfc040";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
