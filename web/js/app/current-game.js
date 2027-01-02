// The level, the figure asked for and the game being played on it.
import { Game, goalsFromUnity, inDatabase, levelFromUnityBlocks, readGoals } from "../game.js?v=966d3ed3c1";
import { LEVEL } from "../level-data.js?v=966d3ed3c1";
import { GOAL_NAMES } from "../goal-names.js?v=966d3ed3c1";
import { readSources } from "../goal-sources.js?v=966d3ed3c1";
import { codeOfName, customGoals, encodeFigure, isCustomName } from "../figures.js?v=966d3ed3c1";
import { parseColor } from "../material.js?v=966d3ed3c1";
import { isLocked as isShut, levelsOf } from "../distribution/offers.js?v=966d3ed3c1";
import { gifts, offers } from "./distribution.js?v=966d3ed3c1";
import { t } from "./language.js?v=966d3ed3c1";
import { LOOK, LOOK_NAME } from "./looks.js?v=966d3ed3c1";
import { keptTags, shownTags } from "../tags.js?v=966d3ed3c1";
import { profile, settings, store } from "./settings.js?v=966d3ed3c1";
import { state } from "./state.js?v=966d3ed3c1";
async function loadLevel() {
    const q = new URLSearchParams(location.search).get("level");
    if (!q)
        return LEVEL;
    try {
        const res = await fetch(q);
        const data = await res.json();
        if (Array.isArray(data))
            return levelFromUnityBlocks(data, [4, 4, 4]);
        return data;
    }
    catch (e) {
        console.warn("Level not loaded, using the built-in one", e);
        return LEVEL;
    }
}
/**
 * Target figures (the Unity "goals" table with solution counts and one stored solution each).
 * data/goals.json by default; ?goals=URL loads them from elsewhere, either in that format or as raw
 * Unity rows (then ?solutions=URL adds the stored solutions). Returns [] if nothing loads.
 */
async function loadGoals() {
    const q = new URLSearchParams(location.search);
    const get = async (url) => (await fetch(url)).json();
    try {
        const data = await get(q.get("goals") || "data/goals.json?v=966d3ed3c1");
        if (!Array.isArray(data))
            return [];
        if (data.length && data[0].hashSeeds !== undefined) {
            const solUrl = q.get("solutions");
            const sols = solUrl ? await get(solUrl).catch(() => []) : [];
            return goalsFromUnity(data, Array.isArray(sols) ? sols : []);
        }
        return readGoals(data);
    }
    catch (e) {
        console.warn("Target figures not loaded, using the plain box", e);
        return [];
    }
}
export const goalLabel = (g) => (g ? g.title || t(GOAL_NAMES[g.name] || g.name) : t("Cubo"));
const DEFAULT_GOAL = "Cube4x4x4";
export const [level, unityGoals] = await Promise.all([loadLevel(), loadGoals()]);
/** The figures of the game this copy has, and those its base or its bundles add. */
const levels = levelsOf(unityGoals, offers);
/** The tables the figures are read from (⚙). */
export const sourcesOn = () => readSources(settings.sources);
/** The game's own figure with the shape of a player's one (goal=mia-CODE), if any: the menu shows it once. */
const builtInOf = (name) => (!sourcesOn().includes("goals") ? undefined : levels.own.find((g) => encodeFigure(g.cells) === codeOfName(name)));
const added = levels.added.filter((g) => !builtInOf(g.name));
export const goals = [...levels.own, ...added,
    ...customGoals(location.search).filter((g) => !builtInOf(g.name) && !added.some((b) => b.name === g.name))]; // the player's own figures (build.html) last
/** The figure the address asks for: it can be played even if the menu leaves it out. */
export const linkedGoal = new URLSearchParams(location.search).get("goal");
const asked = linkedGoal || store.get("kuedro.goal") || DEFAULT_GOAL;
const wanted = (isCustomName(asked) && builtInOf(asked)?.name) || asked;
const inOrder = [goals.find((g) => g.name === wanted), goals.find((g) => g.name === DEFAULT_GOAL), ...goals].filter((g) => !!g && !isShut(offers, gifts.bundles, g));
const kept = keptTags();
export const goal = (linkedGoal ? null : inOrder.find((g) => shownTags(kept, g, settings).length)) || inOrder[0] || null;
export const ownGoal = !!goal && !inDatabase(goal); // not one of the Unity database: its solutions come with it
if (goal)
    store.set("kuedro.goal", goal.name);
// One colour for every piece (like the real set), or each piece its own colour ("multi").
// ?color=rrggbb or ?color=multi; the last choice from the picker is kept.
const colorChoice = new URLSearchParams(location.search).get("color") || store.get("kuedro.color." + LOOK_NAME) || profile?.color;
state.mono = colorChoice === "multi" ? null : parseColor(colorChoice) || (LOOK.multicolor ? null : LOOK.color);
export const game = new Game(level, goal);
export const S = LOOK.cell;
export const D = game.dims;
/** The pieces put down whose check is not over, and the ones it found no solution with (and where they are): no print on them. */
export const unchecked = new Set(), refused = new Map();
export const placeKey = (p) => [p.pos, p.rot, p.formIndex].join();
/** The pieces laid by the challenge: not to be moved or turned until a new game. */
export const lockedPieces = new Set();
export const isLocked = (p) => lockedPieces.has(p) && p.onBoard;
// what the hint depends on: the other pieces well placed (the hinted piece itself may move freely)
export const boardKey = (except) => game.pieces.filter((p) => p !== except && p.onBoard && p.state === "ok")
    .map((p) => p.name + ":" + p.worldCells().map((c) => c.join()).sort().join("|")).join(";");
export const pieceLabel = (p) => (p.isJolly ? t("Jolly") : t("Pezzo {name}", { name: p.pretty }));
/** For a list of pieces: "X", "Jolly". */
export const shortLabel = (p) => (p.isJolly ? t("Jolly") : p.pretty);
