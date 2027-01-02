import { simulatedTries } from "./player-sim.js?v=82c7213894";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
