// What more than one part of the game reads and changes. Everything else belongs to one module, which exports it.
import type { Piece, RGB } from "../game.js";
import type { NewGoal } from "../goal-sources.js";
import type { EdgeDrag, MoveDrag, RotDrag } from "./gesture-options.js";

export const state = {
  /** the piece being moved */
  selected: null as Piece | null,
  /** the piece put down last when, with it there, no solution is left (it glows), and the board it was found on */
  deadPiece: null as Piece | null,
  deadKey: "",
  /** one colour for every piece; null: each its own */
  mono: null as RGB | null,
  /** "bottoni" or "gesti" (controls.ts) */
  controlsMode: "gesti",
  /** what the admin version does when a setting changes and with «Ripristina» (set in profiles-panel.ts) */
  admin: null as { changed(): void; reset(): void } | null,
  /** what the count of solutions shown was made for ("" to count again) */
  countKey: "",
  /** the figure's row of goalsNT: undefined until the server answers, null if it has none */
  levelRow: undefined as NewGoal | null | undefined,
  /** the «Risolto!» box closed by hand, the figure kept */
  solvedClosed: false,
  /** no party for a figure already finished when the page opens */
  partyReady: false,
  /** a tray card pressed in gesture mode (it may be dragged to the table) */
  pendingCard: null as { id: number; piece: Piece; y: number } | null,
  /** how many games were started: a new number, nothing of the one before holds */
  games: 0,
  /** the piece following the pointer now */
  drag: null as MoveDrag | EdgeDrag | RotDrag | null,
  /** the piece under the pointer, and which of its zones */
  hoverPiece: null as Piece | null,
  hoverZone: "",
};
