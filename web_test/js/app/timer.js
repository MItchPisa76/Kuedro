// The challenge's stopwatch (#timer, in the top bar): from «▶ Gioca questa soluzione» to the figure finished.
// It waits while a menu is open (menuOpen in keyboard.ts) or the page is not in view.
import { $ } from "../dom.js?v=1df1652d15";
import { Stopwatch, timeText } from "../stopwatch.js?v=1df1652d15";
import { game } from "./current-game.js?v=1df1652d15";
import { challenge } from "./challenge.js?v=1df1652d15";
import { menuOpen } from "./keyboard.js?v=1df1652d15";
import { state } from "./state.js?v=1df1652d15";
const el = $("timer");
const watch = new Stopwatch();
let games = state.games; // the game it is timing
export const challengeTime = () => watch.ms;
/** A challenge found again (session.ts): its time goes on from here. */
export function resumeTime(ms) {
    watch.set(ms);
    games = state.games;
}
/** At every frame. A new game, or the same one again, starts from 0. */
export function timerFrame(now) {
    if (games !== state.games)
        resumeTime(0);
    const waiting = menuOpen();
    watch.tick(now, challenge.on && !game.solved && !waiting);
    el.classList.toggle("hidden", !challenge.on);
    const text = `${waiting && !game.solved ? "⏸" : "⏱"} ${timeText(watch.ms)}`;
    if (el.textContent !== text)
        el.textContent = text;
}
// out of view there are no frames: the time away must not be counted at the first one back
document.addEventListener("visibilitychange", () => watch.tick(performance.now(), false));
