import { simulatedTries } from "./player-sim.js?v=b74fe3473b";
const worker = self;
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
