export const snapshot = (game) => game.pieces.map((p) => ({ onBoard: p.onBoard, pos: p.pos.slice(), rot: p.rot, form: p.formIndex }));
/** Same for the player: of a piece in the tray neither the place kept nor the form counts. */
const samePiece = (a, b) => a.onBoard === b.onBoard && (!a.onBoard || (a.rot === b.rot && a.form === b.form && a.pos.join() === b.pos.join()));
/** The indices of the pieces that differ between two boards. */
export const changedPieces = (a, b) => a.flatMap((s, i) => (samePiece(s, b[i]) ? [] : [i]));
/** Puts the pieces back as they were (does not emit). Returns the indices of those whose form changed. */
export function applySnapshot(game, snap) {
    const reshaped = [];
    snap.forEach((s, i) => {
        const p = game.pieces[i];
        if (p.forms && p.formIndex !== s.form) {
            p.formIndex = s.form;
            p.setCells(p.forms[s.form].cells);
            reshaped.push(i);
        }
        p.onBoard = s.onBoard;
        p.pos = s.pos.slice();
        p.rot = s.rot;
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
    game;
    limit;
    past = [];
    now;
    gesture = "none"; // stepped: its step is already in `past`
    joining = false;
    constructor(game, limit = 500) {
        this.game = game;
        this.limit = limit;
        this.now = snapshot(game);
    }
    get canUndo() { return this.past.length > 0; }
    note() {
        const next = snapshot(this.game);
        if (changedPieces(this.now, next).length && !this.joining && this.gesture !== "stepped") {
            this.past.push(this.now);
            if (this.past.length > this.limit)
                this.past.shift();
            if (this.gesture === "open")
                this.gesture = "stepped";
        }
        this.now = next;
    }
    begin() { this.end(); this.gesture = "open"; }
    end() {
        // there and back in one gesture: nothing to undo
        if (this.gesture === "stepped" && !changedPieces(this.past[this.past.length - 1], this.now).length)
            this.past.pop();
        this.gesture = "none";
    }
    /** Runs `change` as part of the step before it. */
    join(change) {
        this.joining = true;
        try {
            change();
        }
        finally {
            this.joining = false;
        }
    }
    /** Goes back one step: the board to show and the pieces that change, or null when there is none. */
    undo() {
        const board = this.past.pop();
        if (!board)
            return null;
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
