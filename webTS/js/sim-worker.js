import { simulatedTries } from "./player-sim.js?v=b8496d0d88";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
