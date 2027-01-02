// After «Risolto!»: how to start again (#againAsk), and the next game, prepared while this one is played: another
// solution of the same figure, with some of the pieces laid at this start taken away (one, unless changed there).
import { challengeFrom, fewerPieces } from "../game.js?v=c40791fb63";
import { $ } from "../dom.js?v=c40791fb63";
import { findSolution } from "../solver.js?v=c40791fb63";
import { t } from "./language.js?v=c40791fb63";
import { game, goal, level } from "./current-game.js?v=c40791fb63";
import { counts } from "./goal-menu.js?v=c40791fb63";
import { restart, restartWith, start } from "./restart.js?v=c40791fb63";
import { later } from "./links.js?v=c40791fb63";
import { challenge, playSolution, showRest, storedSolutions } from "./challenge.js?v=c40791fb63";
/** The solution of the next game: null until it is ready, or if the figure has no other one. */
export const next = { play: null };
let preparedFor = null; // the start (its list) the next game was prepared for
let fewer = 1; // how many pieces fewer: one again at every new start
let round = 0; // a new number at each search: what an older one finds is dropped
let search = null;
/** The same text for the same pieces in the same places, whatever the order of their cells. */
const solutionKey = (sol) => Object.keys(sol).sort().map((n) => n + ":" + sol[n].map(String).sort().join("|")).join(";");
const boardKey = () => solutionKey(Object.fromEntries(game.pieces.map((p) => [p.isJolly ? "J" : p.name, p.worldCells()])));
const atRandom = (n) => Math.floor(Math.random() * n);
/** Another solution of the figure, not one of `avoid`: from the database, then the ones of the file, then looked for here. */
async function anotherSolution(avoid, current) {
    if (!goal)
        return null;
    const playable = (sol, index, total, source) => {
        const fit = sol && !avoid.has(solutionKey(sol)) && challengeFrom(game, sol, 0);
        return fit ? { sol, steps: fit.placed, jollyForm: fit.jollyForm, index, total, source } : null;
    };
    const known = await counts.count(goal);
    if (known.origin === "database") {
        const from = atRandom(known.total);
        for (let k = 0; k < Math.min(3, known.total) && current(); k++) {
            const i = (from + k) % known.total, play = playable(await counts.solution(goal, i), i, known.total, "db");
            if (play)
                return play;
        }
    }
    const saved = storedSolutions(), from = atRandom(saved.length);
    for (let k = 0; k < saved.length; k++) {
        const i = (from + k) % saved.length, play = playable(saved[i], i, saved.length, "saved");
        if (play)
            return play;
    }
    if (!current())
        return null;
    search = findSolution(level, goal.cells);
    const found = await search.result;
    return found.state === "found" ? playable(found.solution, -1, 0, "found") : null;
}
/** Looks for the next game's solution: not the one being played, nor the one just built. */
async function prepare() {
    const mine = ++round, current = () => mine === round;
    search?.stop();
    search = next.play = null;
    const avoid = new Set();
    if (game.goal?.solution)
        avoid.add(solutionKey(game.goal.solution));
    if (game.solved)
        avoid.add(boardKey());
    const play = await anotherSolution(avoid, current);
    if (!current())
        return;
    next.play = play;
    if (game.solved)
        againUi();
}
game.onChange(() => {
    if (start.steps === preparedFor)
        return;
    preparedFor = start.steps;
    fewer = 1;
    if (fewerNow())
        prepare();
    else {
        round++;
        search?.stop();
        search = next.play = null;
    }
});
/** «N pezzi in meno» for this start: at least one piece stays (none is «Da vuoto»); 0 when it cannot be offered. */
const fewerNow = () => Math.min(fewer, Math.max(0, start.steps.length - 1));
/** The choices of «Risolto!»: only the ones that make sense for how this game started. */
export function againUi() {
    // the player has built the very solution kept for the next game: another one
    if (next.play && solutionKey(next.play.sol) === boardKey())
        prepare();
    const n = start.steps.length, k = fewerNow();
    const same = n > 0 && n < game.pieces.length; // with every piece laid it would be finished at once
    $("againAsk").classList.toggle("hidden", !n);
    $("againSame").classList.toggle("hidden", !same);
    $("againSame").classList.toggle("btn--accent", !k);
    $("againSame").textContent = n === 1 ? t("Con lo stesso pezzo") : t("Con gli stessi {n} pezzi", { n });
    $("againFewerRow").classList.toggle("hidden", !k);
    $("againFewer").textContent = next.play
        ? (k === 1 ? t("Altra soluzione, 1 pezzo in meno") : t("Altra soluzione, {n} pezzi in meno", { n: k }))
        : k === 1 ? t("Con 1 pezzo in meno") : t("Con {n} pezzi in meno", { n: k });
    const laid = new Set(fewerPieces(start.steps, k).map((s) => s.piece.index));
    showRest($("againDifficulty"), !k ? null : next.play ?? { sol: game.goal?.solution ?? null, jollyForm: challenge.jollyForm }, laid);
    $("againLess").disabled = k <= 1;
    $("againMore").disabled = k >= n - 1;
    $("again").textContent = n ? t("Da vuoto") : t("Gioca ancora");
    $("again").classList.toggle("btn--accent", !n);
}
/** The next game: the prepared solution, or this one again when there is no other. */
function playNext() {
    const steps = fewerPieces(start.steps, fewerNow());
    if (next.play)
        playSolution(next.play, new Set(steps.map((s) => s.piece)));
    else
        restartWith(steps);
}
// between two games there may be an ad (ads.ts)
$("againSame").addEventListener("click", () => later.beforeNextGame(() => restartWith(start.steps)));
$("againFewer").addEventListener("click", () => later.beforeNextGame(playNext));
$("again").addEventListener("click", () => later.beforeNextGame(restart));
for (const [id, d] of [["againLess", -1], ["againMore", 1]])
    $(id).addEventListener("click", () => {
        fewer = Math.max(1, fewerNow() + d);
        againUi();
    });
