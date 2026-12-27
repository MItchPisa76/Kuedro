export const state = {
    /** the piece being moved */
    selected: null,
    /** the piece put down last when, with it there, no solution is left (it glows), and the board it was found on */
    deadPiece: null,
    deadKey: "",
    /** one colour for every piece; null: each its own */
    mono: null,
    /** "bottoni" or "gesti" (controls.ts) */
    controlsMode: "gesti",
    /** what the admin version does when a setting changes and with «Ripristina» (set in profiles-panel.ts) */
    admin: null,
    /** what the count of solutions shown was made for ("" to count again) */
    countKey: "",
    /** the figure's row of goalsNT: undefined until the server answers, null if it has none */
    levelRow: undefined,
    /** the «Risolto!» box closed by hand, the figure kept */
    solvedClosed: false,
    /** no party for a figure already finished when the page opens */
    partyReady: false,
    /** a tray card pressed in gesture mode (it may be dragged to the table) */
    pendingCard: null,
    /** how many games were started: a new number, nothing of the one before holds */
    games: 0,
    /** the piece following the pointer now */
    drag: null,
    /** the piece under the pointer, and which of its zones */
    hoverPiece: null,
    hoverZone: "",
};
