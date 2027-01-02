// How hard each figure is, on its card in the menu: four bars and a word. The rules are in src/difficulty.ts; here what
// they need is found, a figure at a time: the simulated player in a worker, the players' times from the server.
import { LEVELS, METHODS, levelOf, pointsBy, zonesOf } from "../difficulty.js?v=2fb4c39126";
import { find } from "../dom.js?v=2fb4c39126";
import { shapeCodeOf } from "../figures.js?v=2fb4c39126";
import { loadPaces } from "../play-times.js?v=2fb4c39126";
import { SIM_VERSION } from "../player-sim.js?v=2fb4c39126";
import { t } from "./language.js?v=2fb4c39126";
import { settings, store } from "./settings.js?v=2fb4c39126";
let cards = [];
// what is known, by shape: the same one in two tables is judged once
const zones = new Map();
let paces = null; // null: not asked yet
const KEY = "kuedro.difficulty"; // the simulated player takes seconds: its numbers are kept
const tries = new Map(keptTries());
function keptTries() {
    try {
        const { version, tries } = JSON.parse(store.get(KEY) ?? "null") ?? {};
        return version === SIM_VERSION ? Object.entries(tries) : [];
    }
    catch {
        return [];
    }
}
/** The way chosen in ⚙; null: no difficulty on the cards. */
const method = () => METHODS.find((m) => m === settings.difficulty) ?? null;
/** Whether a way needs the simulated player. */
const plays = (by) => by === "both" || by === "tries";
function draw({ el, goal }) {
    const badge = find(el, ".card__difficulty"), code = shapeCodeOf(goal), by = method(), z = zones.get(code), n = noPlayer ? null : tries.get(code);
    const known = by && z !== undefined && (!plays(by) || n !== undefined) && (by !== "times" || paces);
    badge.classList.toggle("hidden", !known);
    if (!known)
        return;
    const points = pointsBy(by, { zones: z, tries: n ?? null, pace: paces?.get(code) }), level = levelOf(points);
    badge.dataset.level = String(level);
    find(badge, "b").textContent = t(LEVELS[level]);
    badge.title = t("Difficoltà: {points} su 100", { points });
}
/** The first card a piece of news is still missing for. */
const missing = (news) => cards.find(({ goal }) => !news.has(shapeCodeOf(goal)))?.goal;
let timer = 0;
/** One figure at a time, so the menu keeps answering meanwhile. */
function judgeZones() {
    timer = 0;
    const goal = missing(zones);
    if (!goal)
        return;
    zones.set(shapeCodeOf(goal), zonesOf(goal.cells).points);
    cards.forEach(draw);
    timer = window.setTimeout(judgeZones);
}
let player = null, noPlayer = false;
/** The next figure for the simulated player; when there are no more it goes. */
function playNext() {
    const goal = plays(method()) ? missing(tries) : undefined;
    if (!goal) {
        player?.terminate();
        player = null;
        return;
    }
    player.postMessage({ code: shapeCodeOf(goal), cells: goal.cells });
}
function startPlayer() {
    if (player || noPlayer || !missing(tries))
        return;
    const fail = () => { player?.terminate(); player = null; noPlayer = true; cards.forEach(draw); }; // the zones alone
    try {
        player = new Worker(new URL("../sim-worker.js?v=2fb4c39126", import.meta.url), { type: "module" });
    }
    catch {
        fail();
        return;
    }
    player.onerror = fail;
    player.onmessage = ({ data }) => {
        tries.set(data.code, data.tries);
        store.set(KEY, JSON.stringify({ version: SIM_VERSION, tries: Object.fromEntries(tries) }));
        cards.forEach(draw);
        playNext();
    };
    playNext();
}
let asked = false;
async function askTimes() {
    if (asked)
        return;
    asked = true;
    paces = await loadPaces();
    cards.forEach(draw);
}
/** The badge of every card, by the way chosen in ⚙; what is not known yet follows by itself. */
export function showDifficulty(now) {
    cards = now;
    cards.forEach(draw);
    const by = method();
    if (!by)
        return;
    timer ||= window.setTimeout(judgeZones);
    if (plays(by))
        startPlayer();
    if (by === "times")
        askTimes();
}
