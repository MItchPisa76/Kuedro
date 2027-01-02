import { game, goal, goals, lockedPieces } from "./current-game.js?v=b74fe3473b";
import { setGoalPanel } from "./goal-menu.js?v=b74fe3473b";
import { placeLayout, start } from "./restart.js?v=b74fe3473b";
import { challenge, challengeUi, setPreview } from "./challenge.js?v=b74fe3473b";
import { refresh } from "./progress.js?v=b74fe3473b";
import { extraHints, setTold, toldList } from "./hint-limit.js?v=b74fe3473b";
import { forgetMoves } from "./undo.js?v=b74fe3473b";
import { challengeTime, resumeTime } from "./timer.js?v=b74fe3473b";
import { leavePlay, resumePlay, savedPlay } from "./play-stats.js?v=b74fe3473b";
import { frame } from "./frame.js?v=b74fe3473b";
import { state } from "./state.js?v=b74fe3473b";
import { provide } from "./links.js?v=b74fe3473b";
// The pieces on the board, per figure, kept in sessionStorage while the tab lives: a reload, or a trip to
// another figure and back, finds them where they were (a challenge too: its solution and its fixed pieces).
const SESSION_KEY = "kuedro.session." + (goal ? goal.name : "");
let restoring = false;
const packStep = (s) => ({ i: s.piece.index, pos: s.pos, rot: s.rot, form: s.formIndex });
const unpackSteps = (list = []) => list.map((s) => ({ piece: game.pieces[s.i], pos: s.pos, rot: s.rot, formIndex: s.form }))
    .filter((s) => s.piece && (s.formIndex == null || game.jollyChoice.includes(s.formIndex))); // a form no longer offered: back in the tray
export function saveSession() {
    if (restoring)
        return;
    const data = {
        pieces: game.pieces.filter((p) => p.onBoard).map((p) => ({ i: p.index, pos: p.pos, rot: p.rot, form: p.isJolly ? p.formIndex : null })),
        locked: [...lockedPieces].filter((p) => p.onBoard).map((p) => p.index),
        hints: toldList(),
        extraHints: extraHints(),
        start: { steps: start.steps.map(packStep), locked: start.locked },
        challenge: challenge.on ? { sol: game.goal?.solution, where: challenge.where, last: challenge.last, jollyForm: challenge.jollyForm, time: challengeTime() } : null,
        play: savedPlay(),
    };
    try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
    }
    catch { /* not kept */ }
}
function restoreSession() {
    let data = null;
    try {
        data = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    }
    catch { /* none */ }
    const list = unpackSteps(data?.pieces);
    restoring = true;
    if (!list.length) {
        setTold(data?.hints, data?.extraHints);
        restoring = false;
        return false;
    } // the hints asked before any piece was laid
    const c = data?.challenge;
    if (c && c.sol && goal) {
        game.goal = { ...goal, solution: c.sol };
        challenge.on = true;
        Object.assign(challenge, { where: c.where, last: c.last, jollyForm: c.jollyForm });
        if (game.jolly)
            game.jolly.allowed = challenge.jollyOnly && c.jollyForm != null ? new Set([c.jollyForm]) : null;
    }
    if (data?.start)
        Object.assign(start, { steps: unpackSteps(data.start.steps), locked: data.start.locked });
    placeLayout(list);
    forgetMoves();
    setTold(data?.hints, data?.extraHints);
    resumeTime(c?.time ?? 0);
    resumePlay(data?.play);
    for (const i of data?.locked || [])
        if (game.pieces[i])
            lockedPieces.add(game.pieces[i]);
    restoring = false;
    state.countKey = "";
    challengeUi();
    refresh();
    return true;
}
provide({ saveSession });
const restored = !new URLSearchParams(location.search).has("fresh") && restoreSession();
state.partyReady = true;
game.onChange(saveSession);
// the time since the last move; on a phone the page may end without a pagehide
const leave = () => { leavePlay(); saveSession(); };
window.addEventListener("pagehide", leave);
document.addEventListener("visibilitychange", () => { if (document.hidden)
    leave(); });
let menuAgain = false;
try {
    menuAgain = sessionStorage.getItem("kuedro.menu") === "1";
    sessionStorage.removeItem("kuedro.menu");
}
catch { }
// a figure just chosen: the dialog with the solution to play; opened with no figure: the figure picker
if (goals.length > 1 && menuAgain && goal)
    setPreview(true);
else if (goals.length > 1 && !restored && !new URLSearchParams(location.search).has("goal"))
    setGoalPanel(true);
requestAnimationFrame(frame);
