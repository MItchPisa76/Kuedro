// The statistics of how the game is played: what happens here told to PlayLog (play-log.ts), which makes the events.
// At every frame it looks at the board, so the other modules need not call it; only session.ts and goal-menu.ts do.
import { $ } from "../dom.js?v=fbaa5058c9";
import { startStats, statsOn, track } from "../analytics.js?v=fbaa5058c9";
import { shapeCode, shapeCodeOf } from "../figures.js?v=fbaa5058c9";
import { newGoals } from "../goal-sources.js?v=fbaa5058c9";
import { PlayLog } from "../play-log.js?v=fbaa5058c9";
import { sendTime } from "../play-times.js?v=fbaa5058c9";
import { game, goal, isLocked, placeKey } from "./current-game.js?v=fbaa5058c9";
import { start } from "./restart.js?v=fbaa5058c9";
import { challenge } from "./challenge.js?v=fbaa5058c9";
import { hintSeq } from "./hints.js?v=fbaa5058c9";
import { menuOpen } from "./keyboard.js?v=fbaa5058c9";
import { state } from "./state.js?v=fbaa5058c9";
import { provide } from "./links.js?v=fbaa5058c9";
/** Nothing touched for this long: the player is not there, the time stops. */
const IDLE = 120_000;
let lastTouch = performance.now();
for (const type of ["pointerdown", "pointermove", "keydown", "wheel"])
    window.addEventListener(type, () => { lastTouch = performance.now(); }, { capture: true, passive: true });
let log = null; // null: nothing to play, the figure is already finished
let games = -1; // the game it is about (state.games)
let hints = 0;
function facts() {
    const laid = start.steps.length;
    return {
        // the figures of the players have names of their own: not to be told
        level: !goal ? "Cube" : goal.custom ? "player_figure" : goal.name,
        mode: challenge.on ? "challenge" : laid ? "photo" : "free", laid, pieces: game.pieces.length, controls: state.controlsMode,
    };
}
const tell = (event, params) => {
    track(event, params);
    if (event === "level_win" && statsOn() && !params.hints)
        void tellTime(game.pieces.length - Number(params.pieces_start), Number(params.seconds));
};
/** The time of a game finished without hints, for the difficulty of the figures (play-times.ts); not of a figure only its player has. */
async function tellTime(missing, seconds) {
    if (!goal)
        return;
    const code = shapeCodeOf(goal);
    if (goal.custom && !(await newGoals().then((all) => [...all.keys()].some((c) => shapeCode(c) === code), () => false)))
        return;
    await sendTime(code, missing, seconds);
}
function follow(next) { log = next; games = state.games; hints = hintSeq; }
export function playFrame(now) {
    if (games !== state.games) {
        log?.leave("new_game");
        const f = facts();
        follow(f.laid < f.pieces && !game.solved ? new PlayLog(f, tell) : null);
        if (challenge.on)
            log?.start();
    }
    if (!log)
        return;
    const mine = game.pieces.filter((p) => !isLocked(p) && !(!start.locked && start.steps.some((s) => s.piece === p)));
    if (mine.some((p) => p.onBoard))
        log.start(); // a free game: from the first piece taken
    log.tick(now, !document.hidden && !menuOpen() && now - lastTouch < IDLE);
    for (; hints < hintSeq; hints++)
        log.hint();
    log.board(mine.map((p) => ({ name: p.isJolly ? "Jolly" : p.name, place: p.onBoard && p.state === "ok" ? placeKey(p) : null, held: p === state.selected })), game.solved);
}
/** The page is being left, or goes out of view. */
export function leavePlay() { log?.tick(performance.now(), false); log?.leave("page"); }
document.addEventListener("visibilitychange", () => { if (!document.hidden)
    log?.back(); });
/** A figure picked in the menu: the page is about to change. */
export function figurePicked() { log?.leave("other_figure"); }
/** For session.ts: kept only if the player agreed to the statistics. */
export const savedPlay = () => (log && games === state.games && statsOn() ? log.save() : null);
export function resumePlay(saved) {
    if (!saved)
        return; // the next frame starts a new one
    follow(PlayLog.resume(saved, tell));
    log?.back();
}
// «Risolto!»: which button (before the new game starts: capture)
const CHOICES = { againSame: "same", againFewer: "fewer", again: "empty", solvedClose: "close" };
$("solved").addEventListener("click", (e) => {
    const id = e.target instanceof Element ? e.target.closest("button")?.id : undefined;
    if (id && CHOICES[id])
        log?.next(CHOICES[id]);
}, true);
/** The player has just agreed (consent-bar.ts). */
export function statsAgreed() { log?.announce(); }
startStats();
provide({ figurePicked });
