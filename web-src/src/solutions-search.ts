// «Trova le soluzioni» of build.html: looks for the solutions of a figure and sends them to the server as they
// are found (table figure_solutions, SQLServer figures.js). What the page shows is in SolutionsState.
import { LEVEL } from "./level-data.js";
import type { Cell, Solution } from "./game.js";
import { findSolutions, type SolutionsEnd } from "./solver.js";
import { sendSolutions } from "./shared-figures.js";

/** How many are looked for, as many as the server keeps for a figure (SQLServer figures.js), and for how long. */
export const MAX_SOLUTIONS = 1000;
const SECONDS = 300;
/** How many go to the server at a time: its limit. */
const BATCH = 100;

export interface SolutionsState {
  phase: "searching" | "stopped" | SolutionsEnd;
  found: number;
  /** how many the server has for this figure, null until it says */
  onServer: number | null;
  /** some are still on their way */
  sending: boolean;
  /** the server does not take them */
  failed: boolean;
}
export interface SolutionsSearch { state: SolutionsState; stop: () => void }

/** ready: whether the server has the figure, once known. onChange: the state changed; `list`: the solutions just found. */
export function collectSolutions(figure: { cells: Cell[]; code: string }, ready: Promise<boolean>, onChange: (list: Solution[]) => void): SolutionsSearch {
  const state: SolutionsState = { phase: "searching", found: 0, onServer: null, sending: false, failed: false };
  const queue: Solution[] = [];

  const send = async () => {
    if (state.sending || state.failed) return;
    state.sending = true;
    state.failed = !(await ready);
    while (queue.length && !state.failed) {
      const total = await sendSolutions(figure.code, queue.splice(0, BATCH));
      if (total === null) state.failed = true;
      else state.onServer = total;
      onChange([]);
    }
    state.sending = false;
    onChange([]);
  };
  const search = findSolutions(LEVEL, figure.cells, {
    max: MAX_SOLUTIONS, seconds: SECONDS,
    onFound: (list) => {
      state.found += list.length;
      queue.push(...list);
      void send();
      onChange(list);
    },
  });
  search.result.then((end) => {
    if (state.phase !== "searching") return;
    state.phase = end;
    onChange([]);
  });
  return {
    state,
    stop: () => {
      if (state.phase !== "searching") return;
      search.stop();
      state.phase = "stopped";
      onChange([]);
    },
  };
}

const many = (n: number) => (n === 1 ? "1 soluzione" : `${n.toLocaleString("it-IT")} soluzioni`);

/** The state in words, for the page. */
export function solutionsText({ phase, found, onServer, sending, failed }: SolutionsState): string {
  const what = {
    searching: found ? `Cerco… ${many(found)} finora.` : "Cerco le soluzioni…",
    stopped: `Ricerca fermata: ${many(found)}.`,
    all: found ? `Trovate tutte: ${many(found)}.` : "Nessuna soluzione.",
    max: `Trovate ${many(found)}: mi fermo qui, ce ne possono essere altre.`,
    time: found ? `Tempo finito: ${many(found)}, ce ne possono essere altre.` : "Tempo finito, nessuna soluzione trovata.",
  }[phase];
  if (failed) return what + " Il server non le ha prese: riprova più tardi.";
  if (phase !== "searching" && sending) return what + " Le mando al server…";
  return onServer === null ? what : `${what} Sul server: ${onServer.toLocaleString("it-IT")}.`;
}
