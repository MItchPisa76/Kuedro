import { simulatedTries } from "./player-sim.js?v=9af346041b";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
