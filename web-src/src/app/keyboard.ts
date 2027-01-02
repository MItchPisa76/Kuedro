// Keyboard and menus.
import { $ } from "../dom.js";
import { actionOf, type ActionId } from "../keys.js";
import { game } from "./current-game.js";
import { select } from "./selection.js";
import { setGoalPanel } from "./goal-menu.js";
import { previewOpen, setPreview } from "./challenge.js";
import { setSettingsPanel } from "./settings-panel.js";
import { setPhotoPanel } from "./photo-import.js";
import { doMove, doRotate, type MoveKind, type RotKind } from "./moves.js";
import { keys } from "./keys-panel.js";
import { undo } from "./undo.js";
import { aboutOpen } from "./about.js";
import { offerOpen } from "./offer-window.js";
import { state } from "./state.js";
import { provide } from "./links.js";

// a menu open (figures, settings, About): the input is for the menu, not the game
export const menuOpen = () => ["goalPanel", "settingsPanel", "photoPanel", "previewPanel"].some((id) => !$(id).classList.contains("hidden")) || aboutOpen() || offerOpen();
export function closeMenus() { setSettingsPanel(false); setGoalPanel(false); setPhotoPanel(false); if (previewOpen()) setPreview(false); }

const move = (kind: MoveKind) => () => doMove(kind), turn = (kind: RotKind) => () => doRotate(kind);
/** What each command does (the keys are in ../keys.ts, chosen in ⚙); false: nothing, the key is left to the browser. `swap` is of axis-moves.ts. */
const DO: Record<Exclude<ActionId, "swap">, () => void | false> & { swap?: undefined } = {
  left: move("left"), right: move("right"), up: move("up"), down: move("down"), away: move("away"), near: move("near"),
  spinL: turn("spinL"), spinR: turn("spinR"), tiltUp: turn("tiltUp"), tiltDown: turn("tiltDown"), turnL: turn("turnL"), turnR: turn("turnR"),
  toTray: () => { if (!state.selected) return false; game.toTray(state.selected); select(null); },
  done: () => { select(null); },
  hint: () => $<HTMLButtonElement>("hint").click(),
  undo: () => undo(),
};

// keyboard (desktop)
window.addEventListener("keydown", (e) => {
  const k = e.key;
  if (menuOpen()) { if (k === "Escape") closeMenus(); return; }
  // typing in a field or moving a slider: not a game key
  const typing = e.target instanceof Element && e.target.closest("input, select, textarea");
  // with Ctrl (Cmd) only undo is the game's: the other shortcuts are the browser's
  if (e.ctrlKey || e.metaKey) {
    if (k.toLowerCase() === "z" && !e.shiftKey && !e.altKey && !typing) { undo(); e.preventDefault(); }
    return;
  }
  if (typing || (e.target instanceof Element && e.target.closest(".panel"))) return;
  if (k === "Escape") { select(null); return; }
  const id = actionOf(keys, e);
  const command = id && DO[id];
  if (command && command() !== false) e.preventDefault();
});

provide({ menuOpen });
