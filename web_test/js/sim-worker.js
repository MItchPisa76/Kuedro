import { simulatedTries } from "./player-sim.js?v=87cf3ecd36";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
