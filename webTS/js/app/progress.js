import { find } from "../dom.js?v=4dfe4f84c4";
import { msg, t } from "./language.js?v=4dfe4f84c4";
import { game, isLocked, pieceLabel, shortLabel } from "./current-game.js?v=4dfe4f84c4";
import { ui } from "./ui.js?v=4dfe4f84c4";
import { startParty, stopParty } from "./party.js?v=4dfe4f84c4";
import { formCards, overlapped, setJollyPanel, trayCards } from "./selection.js?v=4dfe4f84c4";
import { againUi } from "./next-game.js?v=4dfe4f84c4";
import { countSolutions } from "./solution-count.js?v=4dfe4f84c4";
import { state } from "./state.js?v=4dfe4f84c4";
import { provide } from "./links.js?v=4dfe4f84c4";
const STATE_TEXT = { ok: [msg("al suo posto"), "chip--good"], outside: [msg("fuori"), "chip--bad"], overlap: [msg("sovrapposto"), "chip--bad"], tray: [msg("nel vassoio"), ""] };
let wasSolved = false; // solved at the last refresh: the party starts when the figure is just finished
export function refresh() {
    if (game.solved && state.selected) {
        state.selected = null;
        setJollyPanel(false);
    }
    const placed = game.placedCount, total = game.pieces.length;
    ui.progress.textContent = `${placed} / ${total} · ${game.filledCells}/${game.cellCount}`;
    for (const c of trayCards) {
        const p = c.piece, s = p.state;
        c.el.classList.toggle("card--placed", s === "ok");
        c.el.classList.toggle("card--bad", s === "outside" || s === "overlap");
        c.el.classList.toggle("card--selected", p === state.selected);
        c.badge.textContent = isLocked(p) ? "🔒" : s === "ok" ? "✓" : s === "outside" || s === "overlap" ? "!" : "";
        if (p.forms)
            find(c.el, ".card__label").textContent = t("JOLLY") + " " + p.forms[p.formIndex].name;
    }
    for (const c of formCards) {
        c.el.classList.toggle("card--selected", !!game.jolly && game.jolly.formIndex === c.index);
        c.el.classList.toggle("card--off", !!game.jolly && !game.jolly.formIndices().includes(c.index));
    }
    ui.controls.classList.toggle("hidden", !state.selected);
    if (state.selected) {
        ui.pieceName.textContent = state.selected.forms ? t("Jolly") + " · " + state.selected.forms[state.selected.formIndex].name : pieceLabel(state.selected);
        const under = overlapped(state.selected);
        const [text, cls] = under.length ? [t("sopra {pieces}", { pieces: under.map(shortLabel).join(", ") }), "chip--bad"] : STATE_TEXT[state.selected.state];
        ui.pieceStatus.textContent = t(text);
        ui.pieceStatus.className = "chip " + cls;
        ui.jollyForms.classList.toggle("hidden", !state.selected.isJolly);
    }
    if (game.solved && !wasSolved && state.partyReady)
        startParty();
    if (!game.solved && wasSolved)
        stopParty();
    wasSolved = game.solved;
    if (!game.solved)
        state.solvedClosed = false;
    if (game.solved)
        againUi();
    ui.solved.classList.toggle("hidden", !game.solved || state.solvedClosed);
    countSolutions();
}
game.onChange(refresh);
provide({ refresh });
