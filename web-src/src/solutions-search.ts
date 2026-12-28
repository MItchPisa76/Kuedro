// «Trova le soluzioni» of build.html. The search of a figure is cut in ranges of combinations ("parts") that the server
// hands out (SQLServer figure-search.js), so it can be stopped, gone on with from another computer, and done by many at
// once. This page takes some parts and keeps them until they are finished, working on one with each processor
// (search-worker.ts); every few seconds it says how far it got, and takes others. The solutions are gathered here and
// sent that many at a time (SearchEvents.collect); the last ones when the search ends.
// While some are being saved as many again can be found, then the workers wait: so there is never much left to send.
// What the page shows is in SolutionsState.
import { SEARCH_VERSION, STRATEGY } from "./cover-search.js";
import { isJollys } from "./jolly-shapes.js";
import type { Found, Look, Looks, SearchAnswer, SearchRequest } from "./search-worker.js";
import { decodeFigure } from "./figures.js";
import { locale, t } from "./i18n.js";
import { solutionsWord } from "./solution-counts.js";
import { addTally, noTally, reallyDifferent, type Tally } from "./solution-tally.js";
import { exchangeWork, freeWork, sendSolutions, type PartReport, type PartSplit, type SearchState, type WorkPart } from "./shared-figures.js";

/** Milliseconds: a go of a worker, after which the page knows how far it is; and the time between two talks with the server. */
const SLICE = 600, ROUND = 7000;
/** The most parts a computer keeps: the server's limit. */
const MAX_TAKE = 64;
/** Milliseconds before asking again when no part is free, or when the server does not answer. */
const WAIT = 1500, RETRY = 8000, SOON = 100;
/** A part worked on for longer than this (milliseconds) is cut in smaller ones when none is left for the others. */
const LONG = 5000;
/** Solutions sent at a time to a server that does not say how many it takes (SearchState.batch). */
const BATCH = 1000;
/** Milliseconds between two updates of what the page shows of the work here. */
const TELL = 500;
/** Milliseconds after which the solutions go even if they are few: a page that closes loses them, and the work done since the first of them. */
const MAX_KEPT = 5 * 60000;

/** Processors to use: all but one, so the computer stays usable; ?cores= says how many. */
function processors(): number {
  const asked = Number(new URLSearchParams(location.search).get("cores"));
  return Math.min(16, Math.max(1, Math.floor(asked) || Math.min(8, (navigator.hardwareConcurrency || 2) - 1)));
}

/**
 * searching, stopping (the last part is being sent), stopped; all: everything was searched; full: a server not
 * updated keeps no more solutions and stops there; off: the server never answered; old: a newer page began this search; outdated: the server does not note the shape of the jolly, so the solutions with one it has not would mix with the others; unable: no workers here.
 */
export type Phase = "searching" | "stopping" | "stopped" | "all" | "full" | "off" | "old" | "outdated" | "unable";
export interface SolutionsState {
  phase: Phase;
  /** as the server says, null until it does */
  server: SearchState | null;
  /** the server does not answer any more: what was found is kept and sent again */
  waiting: boolean;
  /** what this computer is doing */
  here?: Here;
  /** the new solution a search for one ended with, now on the server (figures.ts solutionOf) */
  one?: string;
}
/** nodes: steps made since the search began here. unsent: solutions on their way to the server. saving: it is taking them now. collect: how many are gathered before sending them. still: no worker has anything to do. */
export interface Here { nodes: number; unsent: number; saving: boolean; still: boolean; collect: number }
export interface SolutionsSearch {
  state: SolutionsState;
  stop: () => void;
  /** Every how many milliseconds onLook gets the pieces tried; 0: never. */
  watch: (every: number) => void;
}
export interface SearchEvents {
  onChange: () => void;
  /** the first solution found here with a shape the jolly has (figures.ts solutionOf) */
  onFirst: (text: string) => void;
  /** whether to stop at the first new solution with a shape the jolly has */
  one: boolean;
  /** how many solutions to gather before sending them: asked every time, so it can change */
  collect: () => number;
  /** the pieces placed at this moment; nodes: all the steps made here */
  onLook: (look: Look) => void;
}

/** No room for more solutions, on a server that cannot go on counting them. */
const stuck = (server: SearchState) => server.full && server.saved === undefined;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const randomName = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Asks that the computer does not go to sleep, while the page is in sight; not every browser can. */
function keepAwake() {
  let lock: WakeLockSentinel | null = null, ended = false;
  const ask = async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const got = await navigator.wakeLock.request("screen");
      if (ended) void got.release(); else lock = got;
    } catch { /* it sleeps as usual */ }
  };
  void ask();
  document.addEventListener("visibilitychange", ask); // it is lost when the page is not in sight
  return { end() { ended = true; document.removeEventListener("visibilitychange", ask); void lock?.release().catch(() => {}); } };
}

/** A worker, with an answer to wait for; also for range-explorer.ts. */
export function openWorker(code: string, onLook: SearchEvents["onLook"]) {
  const w = new Worker(new URL("./search-worker.js", import.meta.url), { type: "module" });
  const ask = <T extends SearchAnswer["type"]>(request: SearchRequest, type: T) => new Promise<Extract<SearchAnswer, { type: T }>>((resolve, reject) => {
    w.onmessage = ({ data }: MessageEvent<SearchAnswer>) => {
      if (data.type === type) resolve(data as Extract<SearchAnswer, { type: T }>);
      else if (data.type === "look") onLook(data.look);
    };
    w.onerror = () => reject(new Error("worker"));
    w.postMessage(request);
  });
  return {
    plan: ask({ type: "open", code }, "plan").then((a) => a.plan),
    run: (part: Pick<WorkPart, "prefix" | "at">, most: number, one: boolean, looks: Looks | null, ms = SLICE) => ask({ type: "run", prefix: part.prefix, at: part.at, ms, most, one, looks }, "end"),
    split: (part: WorkPart) => ask({ type: "split", prefix: part.prefix, at: part.at! }, "split").then((a) => a.split),
    close: () => w.terminate(),
  };
}
type SearchWorker = ReturnType<typeof openWorker>;

/** Something to wait for, that can happen many times. */
function createSignal() {
  let ring = () => {}, next = new Promise<void>((r) => { ring = r; });
  return {
    get next() { return next; },
    ring() { const now = ring; next = new Promise((r) => { ring = r; }); now(); },
  };
}

/** A part this computer has. */
interface HeldPart extends WorkPart {
  share: number;
  done: boolean;
  /** steps the server does not know of yet */
  nodes: number;
  /** solutions the server does not know of yet */
  tally: Tally;
  /** milliseconds of work it does not know of yet */
  ms: number;
  /** where the server knows it is */
  told: string | null;
  /** how many of its solutions are still here: until they are sent the server is not told how far it is, so that whoever goes on with it finds them again if they are lost */
  unsent: number;
  /** a worker is on it */
  busy: boolean;
  /** milliseconds of work here */
  time: number;
  /** to be cut, and then how */
  cut: boolean;
  split: PartSplit | null;
}
const hold = (p: WorkPart): HeldPart => ({ ...p, share: 0, done: false, nodes: 0, tally: noTally(), ms: 0, told: p.at, unsent: 0, busy: false, time: 0, cut: false, split: null });

/** ready: settled when the figure was sent to the server. */
export function searchSolutions(code: string, ready: Promise<boolean>, { onChange, onFirst, onLook, collect, one }: SearchEvents): SolutionsSearch {
  const here: Here = { nodes: 0, unsent: 0, saving: false, still: false, collect: collect() };
  const state: SolutionsState = { phase: "searching", server: null, waiting: false, here };
  const me = randomName(), held = new Map<number, HeldPart>();
  /** found, and not sent yet, with the part each is of */
  let found: { solution: Found; of: HeldPart }[] = [];
  /** Since when there are some. */
  let since = Infinity;
  /** In a search for one: the one found, until the server says whether it had it already. Meanwhile nobody looks for others. */
  let chosen: Found | null = null;
  /** They are as many as asked for. */
  const enough = () => found.length > 0 && (!!chosen || found.length >= (here.collect = collect()));
  /** The worker whose pieces are shown: one that has something to do. */
  let shown: SearchWorker | null = null;
  /** Every how many milliseconds they are shown (0: never), and when they were the last time. */
  let every = 0, looked = -Infinity;
  const look = (l: Look) => {
    looked = performance.now();
    onLook({ ...l, nodes: here.nodes + l.nodes });
  };
  const looksOf = (worker: SearchWorker): Looks | null =>
    every && (shown ??= worker) === worker ? { wait: Math.max(0, looked + every - performance.now()), every } : null;
  let stopping = false, ended = false, first = true, idle = 0;
  /** news: there may be parts for the workers. need: a worker has nothing to do, or it is time to stop. */
  const news = createSignal(), need = createSignal();
  const set = (change: Partial<SolutionsState>) => { Object.assign(state, change); onChange(); };
  /** The work here goes on: shown now and then. */
  let toldAt = 0;
  const tell = () => {
    here.unsent = leaving + found.length;
    const still = jobs.length > 0 && idle >= jobs.length, changed = still !== here.still;
    here.still = still;
    if (!changed && performance.now() - toldAt < TELL) return;
    toldAt = performance.now();
    onChange();
  };
  /** Solutions taken from `found`, not all at the server yet; and when the next talk with it is due. */
  let leaving = 0, due = Infinity;
  /** Asks the server until it answers; null if it never does before «Ferma», or did not even the first time. */
  const insist = async <T>(ask: () => Promise<T | null>): Promise<T | null> => {
    for (;;) {
      const answer = await ask();
      if (answer !== null) { if (state.waiting) { set({ waiting: false }); news.ring(); } return answer; }
      if (stopping || !state.server) return null;
      set({ waiting: true }); // the workers wait too: the server may give their parts to others
      const until = performance.now() + RETRY;
      while (!stopping && performance.now() < until) await Promise.race([wait(until - performance.now()), need.next]);
    }
  };

  function stop() {
    if (state.phase !== "searching") return;
    stopping = true;
    news.ring();
    need.ring();
    set({ phase: "stopping" });
  }

  /** A worker: a part at a time, until it is finished. */
  async function labour(worker: SearchWorker) {
    let mine: HeldPart | undefined;
    while (!stopping && !ended) {
      const free = (p: HeldPart) => held.get(p.part) === p && !p.done && !p.busy && !p.split;
      if (!mine || !free(mine)) mine = [...held.values()].find(free);
      if (state.waiting || !mine || enough() || chosen) {
        const more = news.next;
        idle++;
        if (shown === worker) shown = null;
        need.ring();
        tell();
        await more;
        idle--;
        continue;
      }
      const p = mine, begun = performance.now();
      p.busy = true;
      const got = await worker.run(p, Math.ceil((here.collect - found.length) / cores), one, looksOf(worker));
      const own = got.solutions.find((s) => isJollys(s.jolly));
      const late = one && own && (chosen || state.one); // another was first: this go is as if not done, and finds it again the next time
      if (held.get(p.part) === p && !late) { // else the server took it back meanwhile: somebody else does it
        if (one && own) chosen = own;
        const ms = Math.round(performance.now() - begun);
        Object.assign(p, { at: got.at, share: got.share, nodes: p.nodes + got.nodes, done: got.at === null, time: p.time + ms, ms: p.ms + ms });
        addTally(p.tally, got.tally);
        if (got.solutions.length) {
          if (!found.length) since = performance.now();
          for (const solution of got.solutions) found.push({ solution, of: p });
          p.unsent += got.solutions.length;
        }
        if (first && own) { first = false; onFirst(own.text); }
        if (p.cut && !p.done) p.split = await worker.split(p);
        p.cut = false;
      }
      p.busy = false;
      here.nodes += got.nodes;
      tell();
      if (enough() || performance.now() >= due) need.ring(); // in a page not in sight the timers are late, the workers are not
    }
  }

  /** What the server is told of a part. */
  const report = ({ part, at, share, nodes, done, split, tally, ms }: HeldPart): PartReport => ({ part, at, share, nodes, done, tally: { ...tally, ms }, ...(split ? { split } : {}) });
  /** Sends some of what was found, if `send`, then says how far the parts got and takes others up to `take` (0: gives them all back). Null, "old": see exchangeWork. */
  async function talk(take: () => number, send: boolean, plan?: string[]) {
    let extra = 0;
    const going = send ? found.splice(0, Math.min(here.collect = collect(), state.server?.batch ?? BATCH)) : [];
    if (going.length) {
      since = found.length ? performance.now() : Infinity;
      leaving = going.length;
      here.saving = true;
      news.ring(); // there is room again for what the workers find
      const answer = await insist(() => sendSolutions(code, going.map((f) => f.solution)));
      here.saving = false;
      if (answer === null) return null;
      extra = answer.dropped;
      leaving = 0;
      for (const f of going) f.of.unsent--;
      if (chosen && going.some((f) => f.solution === chosen)) {
        const { text } = chosen;
        chosen = null;
        if (answer.total > (state.server?.saved ?? state.server?.solutions ?? 0)) { state.one = text; stop(); } // else it was there: on with the next
      }
    }
    // the solutions before the report: the server knows how far a part is only when all it gave is safe
    const told = [...held.values()].filter((p) => !p.unsent && (p.nodes || p.done || p.split)), reports = told.map(report);
    const answer = await insist(() => exchangeWork({ code, version: SEARCH_VERSION, worker: me, take: take(), report: reports, extra, ...(plan ? { plan, strategy: STRATEGY } : {}) }));
    if (answer === null || answer === "old" || "needPlan" in answer) return answer;
    told.forEach((p, i) => {
      const r = reports[i];
      Object.assign(p, { nodes: p.nodes - r.nodes, ms: p.ms - r.tally.ms, told: r.at });
      addTally(p.tally, r.tally, -1);
      if (r.split) p.split = null; // cut: the server has the new ones; or it had no room for them
    });
    // what the server says is mine: a part gone was finished, cut, or given to others
    const given = new Map(answer.work.map((w) => [w.part, w]));
    for (const part of held.keys()) if (!given.has(part)) held.delete(part);
    for (const w of answer.work) {
      if (held.get(w.part)?.told !== w.at) held.set(w.part, hold(w));
    }
    set({ server: answer.state });
    news.ring();
    return answer;
  }
  /** None is left for the others: the longest of the parts here is cut. */
  function cutLongest() {
    const long = [...held.values()].filter((p) => !p.done && p.time > LONG).sort((a, b) => b.time - a.time)[0];
    if (long) long.cut = true;
  }

  const workers: SearchWorker[] = [], jobs: Promise<void>[] = [], cores = processors();
  let broken = false;
  const start = (worker: SearchWorker) => {
    jobs.push(labour(worker).catch(() => { broken = true; need.ring(); }));
  };
  /** Takes part in the search until it ends: how it ended. */
  async function search(): Promise<Phase> {
    const plan = await workers[0].plan;
    await ready; // even if it did not go: a busy server may have the figure already, and says so if not
    let more = true, withPlan = false, last = false;
    for (;;) {
      if (stopping && !state.server) return "stopped"; // before it began: nothing to give back
      const begun = performance.now(), parts = [...held.values()];
      /** Parts done that the server still thinks are going on. */
      const kept = () => parts.filter((p) => p.done && p.unsent).length;
      // before they are enough: at the end, when others wait for what is here, when no other part could be held
      const send = stopping || enough() || begun - since > MAX_KEPT || kept() + cores * 2 > MAX_TAKE
        || (!more && (idle > 0 || kept() > 0 || parts.some((p) => p.split)));
      const take = () => {
        const told = parts.filter((p) => p.done && !p.unsent).length, going = parts.length - told;
        if (last) return 0;
        if (stopping) return Math.min(MAX_TAKE, going);
        // more than one each, so as to ask seldom; but not when others could be waiting for them
        if (!more) return kept() ? Math.min(MAX_TAKE, going) : cores;
        return Math.min(MAX_TAKE, Math.max(cores * 4, told * 3, going - kept()) + kept());
      };
      const answer = await talk(take, send, withPlan ? plan : undefined);
      if (answer === null) return state.server ? "stopped" : "off";
      if (answer === "old") return "old";
      if (!("needPlan" in answer ? answer : answer.state).jolly) return "outdated";
      if ("needPlan" in answer) {
        if (withPlan) return "off";
        if (last) return "stopped";
        held.clear(); // begun already: the search was reset («Azzera soluzioni»), its parts are no more
        withPlan = true;
        continue;
      }
      withPlan = false;
      const server = answer.state;
      if (server.finished) return "all";
      if (stuck(server)) return "full";
      if (last) return "stopped";
      if (!jobs.length && !stopping) {
        start(workers[0]);
        for (let i = 1; i < cores; i++) {
          const worker = openWorker(code, look);
          workers.push(worker);
          worker.plan.then(() => start(worker), () => { broken = true; need.ring(); });
        }
      }
      more = server.busy === undefined ? answer.work.length > 0 : server.parts > server.done + server.busy;
      if (!more && server.busy !== undefined) cutLongest();
      // sooner than usual when a worker has nothing to do, but not again and again if there was nothing for it
      const left = () => begun + (enough() ? 0 : idle ? (more ? SOON : WAIT) : ROUND) - performance.now();
      due = begun + ROUND;
      while (!stopping && !broken && left() > 0) await Promise.race([wait(left()), need.next]);
      due = Infinity;
      if (broken) return "unable";
      if (stopping) {
        await Promise.all(jobs); // what the workers were doing is told too
        last = found.length <= Math.min(collect(), state.server?.batch ?? BATCH); // else some more goes before
      }
    }
  }
  async function run(): Promise<Phase> {
    // the page closed: its parts are free for the others at once, not when the server gives up waiting for it
    const leave = () => { if (held.size) freeWork({ code, version: SEARCH_VERSION, worker: me, take: 0, report: [], extra: 0 }); };
    const awake = keepAwake();
    addEventListener("pagehide", leave);
    try { workers.push(openWorker(code, look)); return await search(); } catch { return "unable"; } finally {
      ended = true;
      removeEventListener("pagehide", leave);
      awake.end();
      news.ring();
      for (const w of workers) w.close();
    }
  }
  run().then((phase) => set({ phase, waiting: false }));

  return {
    state,
    stop,
    watch: (ms) => { every = ms; },
  };
}

/**
 * Whether every solution of a figure was looked for. done; checking: yes, and the server is reading them again; failed: some
 * of them are missing there; open: begun, not finished; full: ended before the last,
 * a server not updated goes no further; again: done or begun in the way of before (SEARCH_VERSION), its solutions
 * are there; never: not begun; unknown: the server did not say.
 */
export type SearchStatus = { is: "done"; server?: SearchState } | { is: "open" | "full" | "checking" | "failed"; server: SearchState } | { is: "again" | "never" | "unknown" };
export function statusOf(server: SearchState): SearchStatus {
  return { is: server.check === "failed" ? "failed" : server.check === "running" ? "checking" : server.finished ? "done" : stuck(server) ? "full" : "open", server };
}
/** Asks the server how far the search of a figure is, without taking part in it. */
export async function searchStatus(code: string): Promise<SearchStatus> {
  const answer = await exchangeWork({ code, version: SEARCH_VERSION, worker: "look", take: 0, report: [], extra: 0 });
  if (!answer || answer === "old") return { is: "unknown" };
  if ("state" in answer) return statusOf(answer.state);
  return { is: Object.keys(answer.jolly ?? {}).length ? "again" : "never" };
}

// ---------------------------------------------------------------- in words
const number = (n: number) => n.toLocaleString(locale());
/** "37%", "0,002%": never 100% before the end. */
function percent(share: number): string {
  const p = Math.min(share * 100, 99.9);
  return p.toLocaleString(locale(), p < 1 ? { maximumSignificantDigits: 1 } : { maximumFractionDigits: 1 }) + "%";
}

/** How many solutions have a shape the jolly has: the ones that can be played. */
export function ownSolutions({ solutions, finished, stats, jolly = {} }: SearchState): number {
  if (finished && stats) return stats.found; // also the ones the server had no room for
  return Object.entries(jolly).reduce((n, [name, its]) => n - (isJollys(name) ? 0 : its), solutions);
}

/** What the workers here are waiting for, when none has anything to do; "" while they work. */
export function waitText({ here, server }: SolutionsState): string {
  if (!here?.still || !server) return "";
  if (here.saving || here.unsent >= here.collect) return `Il server sta salvando ${number(here.unsent)} soluzioni, poi la ricerca va avanti.`;
  if (server.parts > server.done + (server.busy ?? 0)) return "Aspetto dal server altri range da provare.";
  return "Qui non ci sono altri range da provare: aspetto che le altre postazioni finiscano i loro.";
}
/** What this computer is doing, so that it is clear that it goes on. */
function hereText(state: SolutionsState): string {
  const { nodes, unsent, saving, collect } = state.here!, waits = waitText(state);
  if (waits) return ` ${waits}`;
  return nodes ? ` Qui: ${number(nodes)} prove${unsent ? `, ${solutionsWord(unsent)} da inviare${saving || unsent >= collect ? "" : ` (si inviano a ${number(collect)})`}` : ""}.` : "";
}

export function solutionsText(state: SolutionsState): string {
  const { phase, server, waiting, here } = state;
  if (phase === "off") return "Il server non risponde: le soluzioni si tengono lì, riprova più tardi.";
  if (phase === "old") return "C'è una versione più nuova di questa pagina: ricaricala.";
  if (phase === "outdated") return "Il server va aggiornato prima di cercare: riavvia il suo Docker.";
  if (phase === "unable") return "Questo browser non riesce a cercarle.";
  if (!server) return phase === "stopped" ? "Ricerca fermata." : "Comincio a cercare…";
  const { solutions, saved = solutions } = server, own = ownSolutions(server), others = solutions - own, many = solutionsWord(own);
  const found = (solutions > saved ? `${many} (sul server le prime ${number(saved)})` : `${many} sul server`)
    + (others ? `, più ${number(others)} con il jolly in una forma che non ha` : "");
  const one = state.one ? "Trovata una soluzione nuova, salvata sul server. " : "";
  if (server.finished) return solutions ? `${one}Trovate tutte: ${found}.` : "Cercato tutto: nessuna soluzione.";
  if (server.check === "failed") return `Il controllo finale non torna: sul server mancano delle soluzioni, o qualcuna è sbagliata. Con «Rifai la ricerca» si ritrovano; quelle che ci sono restano (${found}).`;
  if (phase === "full") return `${found}: per andare oltre il server va aggiornato.`;
  const todo = server.parts - server.done - (server.busy ?? 0);
  const ranges = server.busy === undefined ? "" : ` Range di combinazioni: ${number(server.done)} finiti, ${number(server.busy)} in corso, ${number(todo)} da fare.`;
  const so = `${one}${found}, esplorato ${percent(server.share)}.${ranges}`;
  if (waiting) return `${so} Il server non risponde, riprovo…`;
  if (phase === "stopping") return `${so} Mi fermo…${here?.unsent ? ` Restano da salvare ${number(here.unsent)} soluzioni.` : ""}`;
  if (phase === "stopped") return `${so} Si può riprendere da qui, anche da un altro computer.`;
  return so + (server.workers > 1 ? ` Stanno cercando ${server.workers} postazioni.` : "") + (here ? hereText(state) : "");
}

/** Whether the search is complete, in a few words («Soluzione da giocare» and build.html). */
export function statusText(status: SearchStatus): string {
  switch (status.is) {
    case "done": return status.server?.check ? t("✓ Pronto: ricerca completata, soluzioni controllate") : t("✓ Ricerca completata");
    case "checking": return t("◔ In riflessione: il server ricontrolla le soluzioni ({share})", { share: percent(status.server.checked ?? 0) });
    case "failed": return t("Ricerca da rifare: al controllo finale mancano delle soluzioni");
    case "open": return t("Ricerca non completata (esplorato {share})", { share: percent(status.server.share) });
    case "full": return t("Ricerca non completata (per andare oltre il server va aggiornato)");
    case "again": return t("Ricerca da rifare con il metodo nuovo: le soluzioni già trovate restano");
    case "never": return t("Ricerca mai avviata: non si sa se le soluzioni sono tutte");
    case "unknown": return t("Ricerca: non si sa se è completata, il server non risponde");
  }
}

/** Seconds as "45 s", "12 min", "3 h 20 min". */
export function duration(ms: number): string {
  const s = Math.round(ms / 1000), min = Math.round(s / 60);
  if (s < 120) return `${number(s)} s`;
  return min < 120 ? `${min} min` : `${number(Math.floor(min / 60))} h ${min % 60} min`;
}

/** The statistics of a search, a line each (build.html); none before the server says something. */
export function statsLines(server: SearchState): string[] {
  const { stats, nodes, finished } = server;
  const ms = stats?.ms, lines = [`Prove fatte: ${number(nodes)}` + (ms ? `, in ${duration(ms)} di lavoro dei processori (${number(Math.round(nodes / ms * 1000))} al secondo)` : "") + "."];
  lines.push(`Soluzioni trovate in tutto: ${number(ownSolutions(server))}${finished ? "" : ", finora"}.`);
  const shapes = Object.entries(server.jolly ?? {}).filter(([name, n]) => name && n).sort((a, b) => b[1] - a[1]);
  const list = (own: boolean) => shapes.filter(([name]) => isJollys(name) === own).map(([name, n]) => `${name.replace(/^M/, "")} ${number(n)}`).join(", ");
  if (list(true)) lines.push(`Per forma del jolly: ${list(true)}.`);
  if (list(false)) lines.push(`A parte, con 5 cubi attaccati in una forma che il jolly non ha: ${list(false)}.`);
  if (stats === undefined) return [...lines, "Per contare i doppioni il server va aggiornato."];
  if (stats === null) return [...lines, "Doppioni non contati: ha partecipato una versione vecchia di questa pagina. Per averli: «Azzera soluzioni», e si cerca di nuovo."];
  if (!stats.found) return lines;
  const { found, twins, different, shapes: turned } = stats;
  if (!finished) return [...lines, `Con il jolly uguale a un altro pezzo: ${number(twins)}. Sono doppioni a due a due: quelle davvero diverse sono circa ${number(reallyDifferent(stats, false))}, il numero esatto si sa alla fine.`];
  lines.push(different === found
    ? `Soluzioni davvero diverse: ${number(different)}. I due numeri coincidono: il jolly non prende mai la forma di un altro pezzo.`
    : `Soluzioni davvero diverse: ${number(different)}. I due numeri non coincidono: in ${number(twins)} il jolly ha la forma di un altro pezzo, e scambiandoli si ottiene la stessa costruzione (${number(found - different)} doppioni).`);
  if (turned !== different) lines.push(`La figura è uguale a se stessa anche girata: senza contare le stesse soluzioni girate restano ${number(turned)}.`);
  return lines;
}
