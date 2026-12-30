// How hard each figure is, on its card in the menu: four bars and a word. The rules are in src/difficulty.ts; here what
// they need is found, a figure at a time: the simulated player in a worker, the players' times from the server.
import { LEVELS, METHODS, levelOf, pointsBy, zonesOf, type Method } from "../difficulty.js";
import { find } from "../dom.js";
import { shapeCodeOf } from "../figures.js";
import type { Goal } from "../game.js";
import { loadPaces } from "../play-times.js";
import { SIM_VERSION } from "../player-sim.js";
import type { SimAnswer, SimRequest } from "../sim-worker.js";
import { t } from "./language.js";
import { settings, store } from "./settings.js";

interface Card { el: HTMLElement; goal: Goal }
let cards: Card[] = [];

// what is known, by shape: the same one in two tables is judged once
const zones = new Map<string, number>();
let paces: Map<string, number> | null = null; // null: not asked yet
const KEY = "kuedro.difficulty"; // the simulated player takes seconds: its numbers are kept
const tries = new Map<string, number>(keptTries());
function keptTries(): [string, number][] {
  try {
    const { version, tries } = JSON.parse(store.get(KEY) ?? "null") ?? {};
    return version === SIM_VERSION ? Object.entries(tries as Record<string, number>) : [];
  } catch { return []; }
}

/** The way chosen in ⚙; null: no difficulty on the cards. */
const method = (): Method | null => METHODS.find((m) => m === settings.difficulty) ?? null;

/** Whether a way needs the simulated player. */
const plays = (by: Method | null) => by === "both" || by === "tries";

function draw({ el, goal }: Card) {
  const badge = find(el, ".card__difficulty"), code = shapeCodeOf(goal), by = method(), z = zones.get(code), n = noPlayer ? null : tries.get(code);
  const known = by && z !== undefined && (!plays(by) || n !== undefined) && (by !== "times" || paces);
  badge.classList.toggle("hidden", !known);
  if (!known) return;
  const points = pointsBy(by, { zones: z, tries: n ?? null, pace: paces?.get(code) }), level = levelOf(points);
  badge.dataset.level = String(level);
  find(badge, "b").textContent = t(LEVELS[level]);
  badge.title = t("Difficoltà: {points} su 100", { points });
}

/** The first card a piece of news is still missing for. */
const missing = (news: Map<string, number>) => cards.find(({ goal }) => !news.has(shapeCodeOf(goal)))?.goal;
let timer = 0;
/** One figure at a time, so the menu keeps answering meanwhile. */
function judgeZones() {
  timer = 0;
  const goal = missing(zones);
  if (!goal) return;
  zones.set(shapeCodeOf(goal), zonesOf(goal.cells).points);
  cards.forEach(draw);
  timer = window.setTimeout(judgeZones);
}
let player: Worker | null = null, noPlayer = false;
/** The next figure for the simulated player; when there are no more it goes. */
function playNext() {
  const goal = plays(method()) ? missing(tries) : undefined;
  if (!goal) { player?.terminate(); player = null; return; }
  player!.postMessage({ code: shapeCodeOf(goal), cells: goal.cells } satisfies SimRequest);
}
function startPlayer() {
  if (player || noPlayer || !missing(tries)) return;
  const fail = () => { player?.terminate(); player = null; noPlayer = true; cards.forEach(draw); }; // the zones alone
  try { player = new Worker(new URL("../sim-worker.js", import.meta.url), { type: "module" }); } catch { fail(); return; }
  player.onerror = fail;
  player.onmessage = ({ data }: MessageEvent<SimAnswer>) => {
    tries.set(data.code, data.tries);
    store.set(KEY, JSON.stringify({ version: SIM_VERSION, tries: Object.fromEntries(tries) }));
    cards.forEach(draw);
    playNext();
  };
  playNext();
}
let asked = false;
async function askTimes() {
  if (asked) return;
  asked = true;
  paces = await loadPaces();
  cards.forEach(draw);
}

/** The badge of every card, by the way chosen in ⚙; what is not known yet follows by itself. */
export function showDifficulty(now: Card[]): void {
  cards = now;
  cards.forEach(draw);
  const by = method();
  if (!by) return;
  timer ||= window.setTimeout(judgeZones);
  if (plays(by)) startPlayer();
  if (by === "times") askTimes();
}
