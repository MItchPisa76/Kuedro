// How hard each figure is, on its card in the menu, and a solution begun where one is proposed: four bars and a word. The rules are in src/difficulty.ts; here what
// they need is found, a figure at a time: the simulated player in a worker, the players' times from the server.
import { LEVELS, METHODS, levelOf, pointsBy, pointsLeft, zonesOf } from "../difficulty.js?v=65ec401e59";
import { find } from "../dom.js?v=65ec401e59";
import { shapeCodeOf } from "../figures.js?v=65ec401e59";
import { loadPaces } from "../play-times.js?v=65ec401e59";
import { SIM_VERSION } from "../player-sim.js?v=65ec401e59";
import { t } from "./language.js?v=65ec401e59";
import { later } from "./links.js?v=65ec401e59";
import { settings, store } from "./settings.js?v=65ec401e59";
let cards = [];
// what is known, by shape: the same one in two tables is judged once
const zones = new Map();
/** The zones of a figure, found now if they are not known. */
function zonesFor(goal) {
    const code = shapeCodeOf(goal);
    if (!zones.has(code))
        zones.set(code, zonesOf(goal.cells));
    return zones.get(code);
}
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
/** The way chosen in ⚙; null: no difficulty anywhere. */
const method = () => METHODS.find((m) => m === settings.difficulty) ?? null;
/** Whether a way needs the simulated player. */
const plays = (by) => by === "both" || by === "tries";
/** The four bars and the word, in an element made like the one of the cards (.card__difficulty); null hides it. */
function paint(badge, points) {
    badge.classList.toggle("hidden", points === null);
    if (points === null)
        return;
    const level = levelOf(points);
    badge.dataset.level = String(level);
    find(badge, "b").textContent = t(LEVELS[level]);
    badge.title = t("Difficoltà: {points} su 100", { points });
}
/** News of how hard the figures are: the cards, and the solutions proposed. */
function drawAll() {
    cards.forEach(draw);
    later.challengeUi?.(); // missing while the game loads
}
/** How hard a solution begun is (null: none to show), by the way chosen in ⚙. */
export function paintRest(badge, goal, rest) {
    const by = method();
    if (!by || !rest?.pieces.length) {
        paint(badge, null);
        return;
    }
    const { points, chaos } = zonesFor(goal), code = shapeCodeOf(goal);
    paint(badge, pointsLeft(pointsBy(by, { zones: points, tries: tries.get(code) ?? null, pace: paces?.get(code) }), chaos, rest));
}
function draw({ el, goal }) {
    const badge = find(el, ".card__difficulty"), code = shapeCodeOf(goal), by = method(), z = zones.get(code), n = noPlayer ? null : tries.get(code);
    const known = by && z !== undefined && (!plays(by) || n !== undefined) && (by !== "times" || paces);
    paint(badge, known ? pointsBy(by, { zones: z.points, tries: n ?? null, pace: paces?.get(code) }) : null);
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
    zonesFor(goal);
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
    const fail = () => { player?.terminate(); player = null; noPlayer = true; drawAll(); }; // the zones alone
    try {
        player = new Worker(new URL("../sim-worker.js?v=65ec401e59", import.meta.url), { type: "module" });
    }
    catch {
        fail();
        return;
    }
    player.onerror = fail;
    player.onmessage = ({ data }) => {
        tries.set(data.code, data.tries);
        store.set(KEY, JSON.stringify({ version: SIM_VERSION, tries: Object.fromEntries(tries) }));
        drawAll();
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
    drawAll();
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
