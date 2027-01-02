import { solutionsWord } from "../solution-counts.js?v=82c7213894";
import { t } from "./language.js?v=82c7213894";
import { game, goal, goalLabel, lockedPieces } from "./current-game.js?v=82c7213894";
import { toast, ui } from "./ui.js?v=82c7213894";
import { viewOf } from "./views.js?v=82c7213894";
import { select } from "./selection.js?v=82c7213894";
import { counts } from "./goal-menu.js?v=82c7213894";
import { state } from "./state.js?v=82c7213894";
import { later, provide } from "./links.js?v=82c7213894";
// start again: the figure finished, the same game with the pieces laid at its start, with some fewer,
// or from the empty figure («Risolto!» asks which: next-game.ts)
/** The pieces already laid when this game started (by the challenge or from the photos); none in a free game. */
export const start = { steps: [], locked: false };
/** Starts a game from these pieces, the others in the tray; locked: they cannot be moved. */
export function layStart(steps, locked) {
    Object.assign(start, { steps, locked });
    lockedPieces.clear();
    if (locked)
        for (const s of steps)
            lockedPieces.add(s.piece);
    placeLayout(steps);
    later.forgetMoves();
}
/** The pieces fly to their places one after the other. */
export const flyAll = (steps) => steps.forEach((s, i) => viewOf(s.piece).flyIn(0.25 + i * 0.16));
/** The same game again (a challenge keeps its solution), from these pieces. */
export function restartWith(steps) {
    select(null);
    layStart(steps, start.locked);
    flyAll(steps);
    state.countKey = "";
    const n = steps.length, missing = game.pieces.length - n;
    const laid = n === 1 ? t("1 pezzo già messo") : t("{n} pezzi già messi", { n });
    toast(t("Si ricomincia con {laid}: {missing}.", { laid, missing: missing === 1 ? t("ne manca 1") : t("ne mancano {n}", { n: missing }) }));
}
/** From the empty figure: every piece back to the tray, the challenge over. */
export function restart() {
    Object.assign(start, { steps: [], locked: false });
    later.endChallenge();
    game.clear();
    select(null);
    later.forgetMoves();
}
/** Puts these placements on the board, every other piece in the tray. */
export function placeLayout(list) {
    later.clearHint();
    later.history.begin(); // one step to undo
    for (const p of game.pieces)
        if (p.onBoard)
            game.toTray(p);
    for (const s of list) {
        const p = s.piece;
        if (p.isJolly && s.formIndex != null && s.formIndex !== p.formIndex) {
            game.setJollyForm(s.formIndex);
            viewOf(p).rebuild();
        }
        p.pos = s.pos.slice();
        p.rot = s.rot;
        p.onBoard = true;
    }
    game.emit();
    later.history.end();
}
export function solvedInfoUi() {
    const known = goal && counts.known(goal);
    ui.solvedInfo.textContent = known?.total ? `${goalLabel(goal)} · ${known.origin === "file" ? solutionsWord(known.total) : t("{solutions} nel database", { solutions: solutionsWord(known.total) })}` : "";
}
solvedInfoUi();
provide({ solvedInfoUi });
