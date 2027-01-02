import { simulatedTries } from "./player-sim.js?v=c40791fb63";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
