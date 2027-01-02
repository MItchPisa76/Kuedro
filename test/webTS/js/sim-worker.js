import { simulatedTries } from "./player-sim.js?v=0cd535ab44";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
