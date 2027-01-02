// «Annulla mossa».
import { History, applySnapshot } from "../history.js?v=72d9f20043";
import { $ } from "../dom.js?v=72d9f20043";
import { t } from "./language.js?v=72d9f20043";
import { game, isLocked } from "./current-game.js?v=72d9f20043";
import { toast } from "./ui.js?v=72d9f20043";
import { views } from "./views.js?v=72d9f20043";
import { setJollyPanel } from "./selection.js?v=72d9f20043";
import { setTold } from "./hint-limit.js?v=72d9f20043";
import { clearHint } from "./hints.js?v=72d9f20043";
import { state } from "./state.js?v=72d9f20043";
import { later, provide } from "./links.js?v=72d9f20043";
// «Annulla» and Ctrl+Z go back one move at a time to the start of the game (history.ts). A press of the
// pointer is one move, however many cells the piece goes: a drag, a button held down.
export const history = new History(game);
const undoBtn = $("undo");
const undoUi = () => { undoBtn.disabled = !history.canUndo; };
game.onChange(() => { history.note(); undoUi(); });
/** A new game (or one found again): nothing before it to go back to. */
export function forgetMoves() { state.games++; history.reset(); setTold(); undoUi(); }
window.addEventListener("pointerdown", (e) => { if (e.isPrimary && !later.sticksHeld())
    history.begin(); }, true);
/** With the two sticks the first finger may go while the other still pushes: the move ends with the last (sticks.ts).
 * After every other listener of the release: what they do (a piece dropped far out) is still the same move. */
const endPress = (e) => { if (e.isPrimary)
    setTimeout(() => { if (!later.sticksHeld())
        history.end(); undoUi(); }, 0); };
for (const ev of ["pointerup", "pointercancel"])
    window.addEventListener(ev, endPress);
export function undo() {
    if (state.drag || later.menuOpen())
        return;
    const step = history.undo();
    if (!step) {
        toast(t("Niente da annullare."));
        return;
    }
    for (const i of applySnapshot(game, step.board))
        views[i].rebuild();
    clearHint();
    // the piece that went back stays in hand. Not through select(): it would lay down the one held now
    const p = step.changed.length === 1 ? game.pieces[step.changed[0]] : null;
    state.selected = p && p.onBoard && !isLocked(p) ? p : null;
    if (!state.selected?.isJolly)
        setJollyPanel(false);
    game.emit();
}
undoBtn.addEventListener("click", undo);
provide({ forgetMoves, history });
