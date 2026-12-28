// Starting again, and pieces laid all at once.
import { fewerPieces } from "../game.js?v=e50662af2b";
import { $ } from "../dom.js?v=e50662af2b";
import { solutionsWord } from "../solution-counts.js?v=e50662af2b";
import { t } from "./language.js?v=e50662af2b";
import { store } from "./settings.js?v=e50662af2b";
import { game, goal, goalLabel, lockedPieces } from "./current-game.js?v=e50662af2b";
import { toast, ui } from "./ui.js?v=e50662af2b";
import { viewOf } from "./views.js?v=e50662af2b";
import { select } from "./selection.js?v=e50662af2b";
import { counts } from "./goal-menu.js?v=e50662af2b";
import { state } from "./state.js?v=e50662af2b";
import { later, provide } from "./links.js?v=e50662af2b";
// start again: the figure finished, the same game with the pieces laid at its start, with some fewer,
// or from the empty figure («Risolto!» asks which)
/** The pieces already laid when this game started (by the challenge or from the photos); none in a free game. */
export const start = { steps: [], locked: false };
const FEWER_KEY = "kuedro.again.fewer";
let fewer = Math.max(1, Math.round(Number(store.get(FEWER_KEY))) || 1); // the player's choice, kept
/** «N pezzi in meno» for this start: at least one piece stays (none is «Da vuoto»); 0 when it cannot be offered. */
const fewerNow = () => Math.min(fewer, Math.max(0, start.steps.length - 1));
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
function restartWith(steps) {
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
/** The choices of «Risolto!»: only the ones that make sense for how this game started. */
export function againUi() {
    const n = start.steps.length, k = fewerNow();
    const same = n > 0 && n < game.pieces.length; // with every piece laid it would be finished at once
    $("againAsk").classList.toggle("hidden", !n);
    $("againSame").classList.toggle("hidden", !same);
    $("againSame").textContent = n === 1 ? t("Con lo stesso pezzo") : t("Con gli stessi {n} pezzi", { n });
    $("againFewerRow").classList.toggle("hidden", !k);
    $("againFewer").textContent = k === 1 ? t("Con 1 pezzo in meno") : t("Con {n} pezzi in meno", { n: k });
    $("againLess").disabled = k <= 1;
    $("againMore").disabled = k >= n - 1;
    $("again").textContent = n ? t("Da vuoto") : t("Gioca ancora");
    $("again").classList.toggle("btn--accent", !n);
}
$("againSame").addEventListener("click", () => restartWith(start.steps));
$("againFewer").addEventListener("click", () => restartWith(fewerPieces(start.steps, fewerNow())));
$("again").addEventListener("click", restart);
for (const [id, d] of [["againLess", -1], ["againMore", 1]])
    $(id).addEventListener("click", () => {
        fewer = Math.max(1, fewerNow() + d);
        store.set(FEWER_KEY, String(fewer));
        againUi();
    });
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
