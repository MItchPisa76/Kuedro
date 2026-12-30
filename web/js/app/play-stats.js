// The statistics of how the game is played: what happens here told to PlayLog (play-log.ts), which makes the events.
// At every frame it looks at the board, so the other modules need not call it; only session.ts and goal-menu.ts do.
import { $ } from "../dom.js?v=620d5429c3";
import { startStats, statsOn, track } from "../analytics.js?v=620d5429c3";
import { PlayLog } from "../play-log.js?v=620d5429c3";
import { game, goal, isLocked, placeKey } from "./current-game.js?v=620d5429c3";
import { start } from "./restart.js?v=620d5429c3";
import { challenge } from "./challenge.js?v=620d5429c3";
import { hintSeq } from "./hints.js?v=620d5429c3";
import { menuOpen } from "./keyboard.js?v=620d5429c3";
import { state } from "./state.js?v=620d5429c3";
import { provide } from "./links.js?v=620d5429c3";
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
function follow(next) { log = next; games = state.games; hints = hintSeq; }
export function playFrame(now) {
    if (games !== state.games) {
        log?.leave("new_game");
        const f = facts();
        follow(f.laid < f.pieces && !game.solved ? new PlayLog(f, track) : null);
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
    follow(PlayLog.resume(saved, track));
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
