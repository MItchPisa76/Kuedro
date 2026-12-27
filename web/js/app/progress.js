import { find } from "../dom.js?v=5eba8fdfec";
import { game, isLocked } from "./current-game.js?v=5eba8fdfec";
import { ui } from "./ui.js?v=5eba8fdfec";
import { startParty, stopParty } from "./party.js?v=5eba8fdfec";
import { formCards, overlapped, setJollyPanel, trayCards } from "./selection.js?v=5eba8fdfec";
import { againUi } from "./restart.js?v=5eba8fdfec";
import { countSolutions } from "./solution-count.js?v=5eba8fdfec";
import { state } from "./state.js?v=5eba8fdfec";
import { provide } from "./links.js?v=5eba8fdfec";
const STATE_TEXT = { ok: ["al suo posto", "chip--good"], outside: ["fuori", "chip--bad"], overlap: ["sovrapposto", "chip--bad"], tray: ["nel vassoio", ""] };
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
            find(c.el, ".card__label").textContent = "JOLLY " + p.forms[p.formIndex].name;
    }
    for (const c of formCards) {
        c.el.classList.toggle("card--selected", !!game.jolly && game.jolly.formIndex === c.index);
        c.el.classList.toggle("card--off", !!game.jolly && !game.jolly.formIndices().includes(c.index));
    }
    ui.controls.classList.toggle("hidden", !state.selected);
    if (state.selected) {
        ui.pieceName.textContent = state.selected.forms ? "Jolly · " + state.selected.forms[state.selected.formIndex].name : "Pezzo " + state.selected.pretty;
        const under = overlapped(state.selected);
        const [t, cls] = under.length ? ["sopra " + under.map((q) => (q.isJolly ? "Jolly" : q.pretty)).join(", "), "chip--bad"] : STATE_TEXT[state.selected.state];
        ui.pieceStatus.textContent = t;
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
