import { simulatedTries } from "./player-sim.js?v=2f57deebea";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
