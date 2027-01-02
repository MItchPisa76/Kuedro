import { simulatedTries } from "./player-sim.js?v=8cddeadc44";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
