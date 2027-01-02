import { simulatedTries } from "./player-sim.js?v=3920629638";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
