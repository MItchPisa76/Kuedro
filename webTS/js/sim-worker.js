import { simulatedTries } from "./player-sim.js?v=509fae3741";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
