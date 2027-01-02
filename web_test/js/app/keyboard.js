// Keyboard and menus.
import { $ } from "../dom.js?v=83e40ea204";
import { actionOf } from "../keys.js?v=83e40ea204";
import { game } from "./current-game.js?v=83e40ea204";
import { select } from "./selection.js?v=83e40ea204";
import { setGoalPanel } from "./goal-menu.js?v=83e40ea204";
import { previewOpen, setPreview } from "./challenge.js?v=83e40ea204";
import { setSettingsPanel } from "./settings-panel.js?v=83e40ea204";
import { setPhotoPanel } from "./photo-import.js?v=83e40ea204";
import { doMove, doRotate } from "./moves.js?v=83e40ea204";
import { keys } from "./keys-panel.js?v=83e40ea204";
import { undo } from "./undo.js?v=83e40ea204";
import { aboutOpen } from "./about.js?v=83e40ea204";
import { offerOpen } from "./offer-window.js?v=83e40ea204";
import { state } from "./state.js?v=83e40ea204";
import { provide } from "./links.js?v=83e40ea204";
// a menu open (figures, settings, About): the input is for the menu, not the game
export const menuOpen = () => ["goalPanel", "settingsPanel", "photoPanel", "previewPanel"].some((id) => !$(id).classList.contains("hidden")) || aboutOpen() || offerOpen();
export function closeMenus() { setSettingsPanel(false); setGoalPanel(false); setPhotoPanel(false); if (previewOpen())
    setPreview(false); }
const move = (kind) => () => doMove(kind), turn = (kind) => () => doRotate(kind);
/** What each command does (the keys are in ../keys.ts, chosen in ⚙); false: nothing, the key is left to the browser. `swap` is of axis-moves.ts. */
const DO = {
    left: move("left"), right: move("right"), up: move("up"), down: move("down"), away: move("away"), near: move("near"),
    spinL: turn("spinL"), spinR: turn("spinR"), tiltUp: turn("tiltUp"), tiltDown: turn("tiltDown"), turnL: turn("turnL"), turnR: turn("turnR"),
    toTray: () => { if (!state.selected)
        return false; game.toTray(state.selected); select(null); },
    done: () => { select(null); },
    hint: () => $("hint").click(),
    undo: () => undo(),
};
// keyboard (desktop)
window.addEventListener("keydown", (e) => {
    const k = e.key;
    if (menuOpen()) {
        if (k === "Escape")
            closeMenus();
        return;
    }
    // typing in a field or moving a slider: not a game key
    const typing = e.target instanceof Element && e.target.closest("input, select, textarea");
    // with Ctrl (Cmd) only undo is the game's: the other shortcuts are the browser's
    if (e.ctrlKey || e.metaKey) {
        if (k.toLowerCase() === "z" && !e.shiftKey && !e.altKey && !typing) {
            undo();
            e.preventDefault();
        }
        return;
    }
    if (typing || (e.target instanceof Element && e.target.closest(".panel")))
        return;
    if (k === "Escape") {
        select(null);
        return;
    }
    const id = actionOf(keys, e);
    const command = id && DO[id];
    if (command && command() !== false)
        e.preventDefault();
});
provide({ menuOpen });
