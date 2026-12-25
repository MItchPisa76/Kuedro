// «Trova le soluzioni» of build.html. The search of a figure is cut in parts that the server hands out (SQLServer
// figure-search.js), so it can be stopped, gone on with from another computer, and done by many at once. This page
// takes some parts, works on them for a few seconds (search-worker.ts), sends what it found and how far it got,
// and takes others. What the page shows is in SolutionsState.
import { SEARCH_VERSION } from "./cover-search.js";
import type { Placed, SearchAnswer, SearchRequest } from "./search-worker.js";
import { solutionsWord } from "./solution-counts.js";
import { exchangeWork, sendSolutions, type PartReport, type SearchState, type WorkPart } from "./shared-figures.js";

/** Milliseconds: the longest go at one part (then another, so no hard part holds up the rest), and the work between two talks with the server. */
const SLICE = 1200, ROUND = 7000;
/** Parts taken at a time: few at first, more if they turn out to be short. */
const FIRST_TAKE = 8, MAX_TAKE = 64;
/** Milliseconds before asking again: no part is free, or the server does not answer. */
const WAIT = 4000, RETRY = 8000;
/** Solutions sent at a time: the server's limit. */
const BATCH = 1000;

/**
 * searching, stopping (the last part is being sent), stopped; all: everything was searched; full: a server not
 * updated keeps no more solutions and stops there; off: the server never answered; old: a newer page began this search; unable: no workers here.
 */
export type Phase = "searching" | "stopping" | "stopped" | "all" | "full" | "off" | "old" | "unable";
export interface SolutionsState {
  phase: Phase;
  /** as the server says, null until it does */
  server: SearchState | null;
  /** the server does not answer any more: what was found is kept and sent again */
  waiting: boolean;
}
export interface SolutionsSearch {
  state: SolutionsState;
  stop: () => void;
  /** Whether onLook gets the pieces tried. */
  watch: (on: boolean) => void;
}
export interface SearchEvents {
  onChange: () => void;
  /** the first solution found here (figures.ts solutionOf) */
  onFirst: (text: string) => void;
  /** the pieces placed at this moment, and the steps since the look before */
  onLook: (placed: Placed[], nodes: number) => void;
}

/** No room for more solutions, on a server that cannot go on counting them. */
const stuck = (server: SearchState) => server.full && server.saved === undefined;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const randomName = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");

/** The worker, with an answer to wait for. */
function openWorker(code: string, onLook: SearchEvents["onLook"]) {
  const w = new Worker(new URL("./search-worker.js", import.meta.url), { type: "module" });
  const ask = <T extends SearchAnswer["type"]>(request: SearchRequest, type: T) => new Promise<Extract<SearchAnswer, { type: T }>>((resolve, reject) => {
    w.onmessage = ({ data }: MessageEvent<SearchAnswer>) => {
      if (data.type === type) resolve(data as Extract<SearchAnswer, { type: T }>);
      else if (data.type === "look") onLook(data.placed, data.nodes);
    };
    w.onerror = () => reject(new Error("worker"));
    w.postMessage(request);
  });
  return {
    plan: ask({ type: "open", code }, "plan").then((a) => a.plan),
    run: (part: WorkPart, watch: boolean) => ask({ type: "run", prefix: part.prefix, at: part.at, ms: SLICE, watch }, "end"),
    close: () => w.terminate(),
  };
}

/** ready: whether the server has the figure, once known. */
export function searchSolutions(code: string, ready: Promise<boolean>, { onChange, onFirst, onLook }: SearchEvents): SolutionsSearch {
  const state: SolutionsState = { phase: "searching", server: null, waiting: false };
  const me = randomName();
  let watching = false, stopping = false, wake = () => {};
  const set = (change: Partial<SolutionsState>) => { Object.assign(state, change); onChange(); };
  /** Waits, but not after «Ferma». */
  const pause = (ms: number) => (stopping ? Promise.resolve() : Promise.race([wait(ms), new Promise<void>((r) => { wake = r; })]));
  /** Asks the server until it answers; null if it never does before «Ferma», or did not even the first time. */
  const insist = async <T>(ask: () => Promise<T | null>): Promise<T | null> => {
    for (;;) {
      const answer = await ask();
      if (answer !== null) { if (state.waiting) set({ waiting: false }); return answer; }
      if (stopping || !state.server) return null;
      set({ waiting: true });
      await pause(RETRY);
    }
  };

  /** Works on these parts for a round: how far each one got. */
  const work = async (parts: WorkPart[], worker: ReturnType<typeof openWorker>) => {
    const reports: PartReport[] = parts.map(({ part, at }) => ({ part, at, share: 0, nodes: 0, done: false })), solutions: string[] = [];
    const end = performance.now() + ROUND;
    let tried = 0;
    for (let left = reports; left.length && !stopping && performance.now() < end; left = left.filter((r) => !r.done))
      for (const r of left) {
        if (stopping || performance.now() >= end) break;
        const got = await worker.run({ part: r.part, prefix: parts[reports.indexOf(r)].prefix, at: r.at }, watching);
        Object.assign(r, { at: got.at, share: got.share, nodes: r.nodes + got.nodes, done: got.at === null });
        solutions.push(...got.solutions);
        tried++;
      }
    // the parts not touched go back as they were: no report, the server frees them at the next exchange
    return { reports: reports.filter((r) => r.nodes), solutions, tried };
  };

  const run = async (): Promise<Phase> => {
    let worker: ReturnType<typeof openWorker>;
    try { worker = openWorker(code, onLook); } catch { return "unable"; }
    try {
      const plan = await worker.plan;
      if (!(await ready)) return "off";
      let take = FIRST_TAKE, report: PartReport[] = [], extra = 0, first = true, withPlan = false;
      for (;;) {
        const answer = await insist(() => exchangeWork({ code, version: SEARCH_VERSION, worker: me, take: stopping ? 0 : take, report, extra, ...(withPlan ? { plan } : {}) }));
        if (answer === null) return state.server ? "stopped" : "off";
        if (answer === "old") return "old";
        if ("needPlan" in answer) {
          if (withPlan) return "off";
          withPlan = true;
          continue;
        }
        withPlan = false;
        report = [];
        extra = 0;
        set({ server: answer.state });
        if (answer.state.finished) return "all";
        if (stuck(answer.state)) return "full";
        if (stopping) return "stopped";
        if (!answer.work.length) { await pause(WAIT); continue; } // the others have them all
        const done = await work(answer.work, worker);
        take = Math.min(MAX_TAKE, done.tried >= answer.work.length ? answer.work.length * 2 : done.tried + 1);
        if (done.solutions.length && first) { first = false; onFirst(done.solutions[0]); }
        // the solutions before the report: a part is done only when what it gave is safe
        for (let i = 0; i < done.solutions.length; i += BATCH) {
          const dropped = await insist(() => sendSolutions(code, done.solutions.slice(i, i + BATCH)));
          if (dropped === null) return "stopped";
          extra += dropped;
        }
        report = done.reports;
      }
    } catch { return "unable"; } finally { worker.close(); }
  };
  run().then((phase) => set({ phase, waiting: false }));

  return {
    state,
    stop: () => {
      if (state.phase !== "searching") return;
      stopping = true;
      wake();
      set({ phase: "stopping" });
    },
    watch: (on) => { watching = on; },
  };
}

/**
 * Whether every solution of a figure was looked for. done; open: begun, not finished; full: ended before the last,
 * a server not updated goes no further; never: not begun; unknown: the server did not say.
 */
export type SearchStatus = { is: "done"; server?: SearchState } | { is: "open" | "full"; server: SearchState } | { is: "never" | "unknown" };
export function statusOf(server: SearchState): SearchStatus {
  return { is: server.finished ? "done" : stuck(server) ? "full" : "open", server };
}
/** Asks the server how far the search of a figure is, without taking part in it. */
export async function searchStatus(code: string): Promise<SearchStatus> {
  const answer = await exchangeWork({ code, version: SEARCH_VERSION, worker: "look", take: 0, report: [], extra: 0 });
  if (!answer || answer === "old") return { is: "unknown" };
  return "state" in answer ? statusOf(answer.state) : { is: "never" };
}

// ---------------------------------------------------------------- in words
/** "37%", "0,002%": never 100% before the end. */
function percent(share: number): string {
  const p = Math.min(share * 100, 99.9);
  return p.toLocaleString("it-IT", p < 1 ? { maximumSignificantDigits: 1 } : { maximumFractionDigits: 1 }) + "%";
}

export function solutionsText({ phase, server, waiting }: SolutionsState): string {
  if (phase === "off") return "Il server non risponde: le soluzioni si tengono lì, riprova più tardi.";
  if (phase === "old") return "C'è una versione più nuova di questa pagina: ricaricala.";
  if (phase === "unable") return "Questo browser non riesce a cercarle.";
  if (!server) return phase === "stopped" ? "Ricerca fermata." : "Comincio a cercare…";
  const { solutions, saved = solutions } = server, many = (server.atLeast ? "almeno " : "") + solutionsWord(solutions);
  const found = solutions > saved ? `${many} (sul server le prime ${saved.toLocaleString("it-IT")})` : `${many} sul server`;
  if (server.finished) return solutions ? `Trovate tutte: ${found}.` : "Cercato tutto: nessuna soluzione.";
  if (phase === "full") return `${found}: per andare oltre il server va aggiornato.`;
  const so = `${found}, esplorato ${percent(server.share)}.`;
  if (waiting) return `${so} Il server non risponde, riprovo…`;
  if (phase === "stopping") return `${so} Mi fermo…`;
  if (phase === "stopped") return `${so} Si può riprendere da qui, anche da un altro computer.`;
  return so + (server.workers > 1 ? ` Stanno cercando ${server.workers} postazioni.` : "");
}

/** Whether the search is complete, in a few words («Soluzione da giocare» and build.html). */
export function statusText(status: SearchStatus): string {
  switch (status.is) {
    case "done": return "✓ Ricerca completata";
    case "open": return `Ricerca non completata (esplorato ${percent(status.server.share)})`;
    case "full": return "Ricerca non completata (per andare oltre il server va aggiornato)";
    case "never": return "Ricerca mai avviata: non si sa se le soluzioni sono tutte";
    case "unknown": return "Ricerca: non si sa se è completata, il server non risponde";
  }
}
