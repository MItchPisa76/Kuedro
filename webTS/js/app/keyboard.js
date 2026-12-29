// Keyboard and menus.
import { $ } from "../dom.js?v=5afa0b8053";
import { game } from "./current-game.js?v=5afa0b8053";
import { select } from "./selection.js?v=5afa0b8053";
import { setGoalPanel } from "./goal-menu.js?v=5afa0b8053";
import { previewOpen, setPreview } from "./challenge.js?v=5afa0b8053";
import { setSettingsPanel } from "./settings-panel.js?v=5afa0b8053";
import { setPhotoPanel } from "./photo-import.js?v=5afa0b8053";
import { doMove, doRotate } from "./moves.js?v=5afa0b8053";
import { undo } from "./undo.js?v=5afa0b8053";
import { aboutOpen } from "./about.js?v=5afa0b8053";
import { state } from "./state.js?v=5afa0b8053";
import { provide } from "./links.js?v=5afa0b8053";
// a menu open (figures, settings, About): the input is for the menu, not the game
export const menuOpen = () => ["goalPanel", "settingsPanel", "photoPanel", "previewPanel"].some((id) => !$(id).classList.contains("hidden")) || aboutOpen();
export function closeMenus() { setSettingsPanel(false); setGoalPanel(false); setPhotoPanel(false); if (previewOpen())
    setPreview(false); }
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
    const mv = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", PageUp: "away", PageDown: "near" }[k];
    const rt = { q: "spinL", e: "spinR", r: "tiltUp", f: "tiltDown", a: "turnL", d: "turnR" }[k.toLowerCase()];
    if (mv) {
        doMove(mv);
        e.preventDefault();
    }
    else if (rt)
        doRotate(rt);
    else if (k === "Escape")
        select(null);
    else if (k === "Backspace" && state.selected) {
        game.toTray(state.selected);
        select(null);
        e.preventDefault();
    }
    else if (k.toLowerCase() === "h")
        $("hint").click();
});
provide({ menuOpen });
