import { simulatedTries } from "./player-sim.js?v=72d9f20043";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
