// Undo: the board before each of the player's moves. Pure logic (Node, tests/history.test.mjs); app.ts
// wires it to the game, the «Annulla» button and Ctrl+Z (section "undo").
import type { Cell, Game } from "./game.js";

/** A piece as it stood: on the board or in the tray, where, how turned, the jolly's form. */
export interface PieceSnap { onBoard: boolean; pos: Cell; rot: number; form: number }
/** Every piece, in the order of game.pieces. */
export type BoardSnap = PieceSnap[];

export const snapshot = (game: Game): BoardSnap =>
  game.pieces.map((p) => ({ onBoard: p.onBoard, pos: p.pos.slice(), rot: p.rot, form: p.formIndex }));

/** Same for the player: of a piece in the tray neither the place kept nor the form counts. */
const samePiece = (a: PieceSnap, b: PieceSnap) =>
  a.onBoard === b.onBoard && (!a.onBoard || (a.rot === b.rot && a.form === b.form && a.pos.join() === b.pos.join()));
/** The indices of the pieces that differ between two boards. */
export const changedPieces = (a: BoardSnap, b: BoardSnap): number[] => a.flatMap((s, i) => (samePiece(s, b[i]) ? [] : [i]));

/** Puts the pieces back as they were (does not emit). Returns the indices of those whose form changed. */
export function applySnapshot(game: Game, snap: BoardSnap): number[] {
  const reshaped: number[] = [];
  snap.forEach((s, i) => {
    const p = game.pieces[i];
    if (p.forms && p.formIndex !== s.form) { p.formIndex = s.form; p.setCells(p.forms[s.form].cells); reshaped.push(i); }
    p.onBoard = s.onBoard; p.pos = s.pos.slice(); p.rot = s.rot;
  });
  return reshaped;
}

/**
 * The boards to go back to. `note` is called at every change of the game and tells by itself whether
 * something really moved. Changes make one step each, except:
 * - between `begin` and `end` (a press of the pointer: a whole drag) they are one step together;
 * - inside `join` they belong to the step before (what the game does by itself after a move).
 */
export class History {
  private past: BoardSnap[] = [];
  private now: BoardSnap;
  private gesture: "none" | "open" | "stepped" = "none"; // stepped: its step is already in `past`
  private joining = false;

  constructor(private game: Game, private limit = 500) { this.now = snapshot(game); }

  get canUndo() { return this.past.length > 0; }

  note() {
    const next = snapshot(this.game);
    if (changedPieces(this.now, next).length && !this.joining && this.gesture !== "stepped") {
      this.past.push(this.now);
      if (this.past.length > this.limit) this.past.shift();
      if (this.gesture === "open") this.gesture = "stepped";
    }
    this.now = next;
  }

  begin() { this.end(); this.gesture = "open"; }
  end() {
    // there and back in one gesture: nothing to undo
    if (this.gesture === "stepped" && !changedPieces(this.past[this.past.length - 1], this.now).length) this.past.pop();
    this.gesture = "none";
  }

  /** Runs `change` as part of the step before it. */
  join(change: () => void) {
    this.joining = true;
    try { change(); } finally { this.joining = false; }
  }

  /** Goes back one step: the board to show and the pieces that change, or null when there is none. */
  undo(): { board: BoardSnap; changed: number[] } | null {
    const board = this.past.pop();
    if (!board) return null;
    const changed = changedPieces(this.now, board);
    this.now = board;
    this.gesture = "none";
    return { board, changed };
  }

  /** A new game: from here there is nothing to go back to. */
  reset() {
    this.past = [];
    this.gesture = "none";
    this.now = snapshot(this.game);
  }
}
