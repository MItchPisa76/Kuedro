// The calls to a module that is loaded after the one that calls it (app.ts has the order): `later.refresh()`.
// Each module offers its own with `provide` at its end. They are for functions run after the page is loaded;
// to what is loaded before, a plain import.
import type * as views from "./views.js";
import type * as thumbs from "./thumbs.js";
import type * as selection from "./selection.js";
import type * as goalMenu from "./goal-menu.js";
import type * as restart from "./restart.js";
import type * as challenge from "./challenge.js";
import type * as settingsPanel from "./settings-panel.js";
import type * as figureOptions from "./figure-options.js";
import type * as photoImport from "./photo-import.js";
import type * as solutionCount from "./solution-count.js";
import type * as progress from "./progress.js";
import type * as overlap from "./overlap.js";
import type * as screenOptions from "./screen-options.js";
import type * as hints from "./hints.js";
import type * as putDown from "./put-down.js";
import type * as undo from "./undo.js";
import type * as keyboard from "./keyboard.js";
import type * as turnFollow from "./turn-follow.js";
import type * as drag from "./drag.js";
import type * as session from "./session.js";
import type * as playStats from "./play-stats.js";
import type * as axisMoves from "./axis-moves.js";
import type * as sticks from "./sticks.js";
import type * as visitor from "./visitor.js";
import type * as ads from "./ads.js";

type Later =
    Pick<typeof views, "views">
  & Pick<typeof thumbs, "trayPose">
  & Pick<typeof selection, "trayCards">
  & Pick<typeof goalMenu, "setGoalPanel">
  & Pick<typeof restart, "solvedInfoUi">
  & Pick<typeof challenge, "buildPreview" | "challengeUi" | "endChallenge" | "setPreview">
  & Pick<typeof settingsPanel, "printBox" | "showSettings">
  & Pick<typeof figureOptions, "saveFixed">
  & Pick<typeof photoImport, "goalImported" | "setPhotoPanel" | "startPlay">
  & Pick<typeof solutionCount, "countSolutions">
  & Pick<typeof progress, "refresh">
  & Pick<typeof overlap, "showOverlap">
  & Pick<typeof screenOptions, "applyScreen">
  & Pick<typeof hints, "clearHint">
  & Pick<typeof putDown, "checkPutDown">
  & Pick<typeof undo, "forgetMoves" | "history">
  & Pick<typeof keyboard, "menuOpen">
  & Pick<typeof drag, "endDrag" | "grabZone" | "moveOne" | "startGesture">
  & Pick<typeof turnFollow, "endSpin" | "turnBy">
  & Pick<typeof session, "saveSession">
  & Pick<typeof playStats, "figurePicked">
  & Pick<typeof axisMoves, "axisClick" | "axisInHand" | "axisMode" | "newTurn">
  & Pick<typeof sticks, "sticksHeld">
  & Pick<typeof ads, "beforeNextGame" | "offerHint" | "showMenuAd">
  & Pick<typeof visitor, "onVisitor" | "tapVisitor">;

export const later = {} as Later;
export const provide = (part: Partial<Later>) => { Object.assign(later, part); };
