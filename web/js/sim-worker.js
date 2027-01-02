import { simulatedTries } from "./player-sim.js?v=2fb4c39126";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
