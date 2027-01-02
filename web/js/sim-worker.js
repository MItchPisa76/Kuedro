import { simulatedTries } from "./player-sim.js?v=b9f48ae0b9";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
