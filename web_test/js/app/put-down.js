// The piece just put down: is there still a solution with it there?
import { countCovers, coverProblem } from "../game.js?v=3c3cc98bf4";
import { t } from "./language.js?v=3c3cc98bf4";
import { settings } from "./settings.js?v=3c3cc98bf4";
import { boardKey, game, pieceLabel, placeKey, refused, unchecked } from "./current-game.js?v=3c3cc98bf4";
import { toast } from "./ui.js?v=3c3cc98bf4";
import { facePrint } from "./figure-print.js?v=3c3cc98bf4";
import { viewOf } from "./views.js?v=3c3cc98bf4";
import { HINT_STEPS } from "./hints.js?v=3c3cc98bf4";
import { state } from "./state.js?v=3c3cc98bf4";
import { provide } from "./links.js?v=3c3cc98bf4";
/**
 * After a piece is put down: a solution with every piece placed as now? The piece answers (reactions.ts,
 * setting `reactions`): happy if there is one, else an error, and it glows until the board changes.
 * Not known within the steps: nothing said. The print of the figure waits for it too (PieceView.showPrint).
 * quiet: only for the print, the piece was put down before.
 */
let deadWorker = null, deadSeq = 0;
export function checkPutDown(p, quiet = false) {
    const key = boardKey(null), seq = ++deadSeq;
    unchecked.clear(); // the check is of the whole board
    if (game.solved) {
        refused.clear();
        return;
    }
    if (!quiet)
        unchecked.add(p);
    const { rows, ncol } = coverProblem(game);
    const done = (count, complete) => {
        if (seq !== deadSeq || boardKey(null) !== key || !p.onBoard)
            return;
        unchecked.clear();
        if (count === 0 && !complete)
            return;
        if (count > 0)
            refused.clear();
        else if (!quiet)
            refused.set(p, placeKey(p));
        if (quiet)
            return;
        if (settings.reactions)
            viewOf(p).react(count > 0 ? "good" : "bad");
        if (count === 0) {
            state.deadPiece = p;
            state.deadKey = key;
            toast(t("{piece}: messo così non c'è più nessuna soluzione.", { piece: pieceLabel(p) }), 4000);
        }
    };
    try {
        deadWorker?.terminate();
        deadWorker = new Worker(new URL("../count-worker.js?v=3c3cc98bf4", import.meta.url), { type: "module" });
        deadWorker.onmessage = (e) => { if (e.data.done) {
            done(e.data.count, e.data.complete);
            deadWorker?.terminate();
            deadWorker = null;
        } };
        deadWorker.onerror = () => { deadWorker = null; if (seq === deadSeq)
            unchecked.clear(); };
        deadWorker.postMessage({ id: seq, rows, ncol, maxNodes: HINT_STEPS, limit: 1 });
    }
    catch {
        const r = countCovers(rows, ncol, { maxNodes: HINT_STEPS / 4, limit: 1 });
        done(r.count, r.complete);
    }
}
// a piece without its print because of the others: checked again when they have changed
let recheck = 0;
function checkAgain() {
    clearTimeout(recheck);
    if (!facePrint || !(refused.size || unchecked.size))
        return;
    recheck = window.setTimeout(() => {
        for (const p of refused.keys())
            if (!p.onBoard)
                refused.delete(p);
        const p = [...unchecked, ...refused.keys()].find((x) => x.onBoard);
        if (state.selected || deadWorker)
            checkAgain(); // later: a piece in hand, or a check going on
        else if (p)
            checkPutDown(p, true);
    }, 400);
}
game.onChange(checkAgain);
game.onChange(() => { if (state.deadPiece && boardKey(null) !== state.deadKey) {
    state.deadPiece = null;
    state.deadKey = "";
} });
provide({ checkPutDown });
