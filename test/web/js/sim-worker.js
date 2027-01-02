import { simulatedTries } from "./player-sim.js?v=65ec401e59";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
