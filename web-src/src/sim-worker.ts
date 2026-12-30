// Runs the simulated player (player-sim.ts) away from the page. Message in: {code, cells}; out: {code, tries}.
import type { Cell } from "./game.js";
import { simulatedTries } from "./player-sim.js";

export interface SimRequest { code: string; cells: Cell[] }
export interface SimAnswer { code: string; tries: number }

const worker = self as unknown as { onmessage: ((e: MessageEvent<SimRequest>) => void) | null; postMessage(m: SimAnswer): void };
worker.onmessage = ({ data: { code, cells } }) => worker.postMessage({ code, tries: simulatedTries(cells) });
