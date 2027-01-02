// How a game is played, as events for the statistics: started, each piece in place, finished, left, found again, what comes after.
// Without the page (tested in tests/play-log.test.mjs): app/play-stats.ts says what happens in the game, analytics.ts sends.
// What each event is for, and how to read them in Google Analytics: ANALYTICS.md. A new event or parameter goes there too.
import { Stopwatch } from "./stopwatch.js?v=6651d9da2a";
/** The time played, in a few groups that sort by themselves. */
const BANDS = [[60, "00-01 min"], [120, "01-02 min"], [300, "02-05 min"], [600, "05-10 min"], [1200, "10-20 min"], [2400, "20-40 min"]];
export const timeBand = (seconds) => BANDS.find(([to]) => seconds < to)?.[1] ?? "40+ min";
const two = (n) => String(n).padStart(2, "0"); // text that sorts: «04» before «10»
export class PlayLog {
    facts;
    send;
    watch = new Stopwatch();
    /** the first move made: only from then on is it a game */
    started = false;
    /** told as left, not found again yet */
    away = false;
    /** finished, or left for good */
    over = false;
    won = false;
    /** the board was looked at once: what was already there is not a move */
    seen = false;
    /** what comes after the end was told */
    answered = false;
    hints = 0;
    /** pieces in their place, the ones laid at the start too */
    placed;
    /** when the last piece went in its place */
    lastMs = 0;
    /** where each piece was put last, and how many different places it had */
    places = new Map();
    tries = new Map();
    /** where each piece is now, and since when */
    now = new Map();
    constructor(facts, send) {
        this.facts = facts;
        this.send = send;
        this.placed = facts.laid;
    }
    get running() { return this.started && !this.over; }
    params() {
        const seconds = Math.round(this.watch.ms / 1000);
        return { ...this.startParams(), pieces_placed: two(this.placed), seconds, time_band: timeBand(seconds), hints: this.hints };
    }
    tell(event, more = {}) { this.send(event, { ...this.params(), ...more }); }
    /** The time passes only when `playing`: page in view, no menu, the player there. */
    tick(now, playing) { this.watch.tick(now, playing && this.running); }
    /** The first move, or «Gioca». */
    start() {
        if (this.started || this.over)
            return;
        this.started = true;
        this.send("level_start", this.startParams());
    }
    startParams() {
        const { level, mode, laid, controls } = this.facts;
        return { level_name: level, play_mode: mode, pieces_start: two(laid), controls };
    }
    /** The player has just agreed to the statistics: the game going on is told from its start. */
    announce() { if (this.running)
        this.send("level_start", this.startParams()); }
    hint() { if (this.running)
        this.hints++; }
    /** The pieces of the player (not the fixed ones) as they are now. */
    board(pieces, solved) {
        const ms = this.watch.ms, down = [];
        for (const { name, place, held } of pieces) {
            let was = this.now.get(name);
            if (!was || was.place !== place)
                this.now.set(name, (was = { place, since: ms }));
            if (place && !held && this.places.get(name) !== place)
                down.push({ name, place, since: was.since });
        }
        if (this.over)
            return;
        const inPlace = pieces.filter((p) => p.place && !p.held).length;
        this.placed = this.facts.pieces - pieces.length + inPlace;
        for (const p of down)
            this.places.set(p.name, p.place);
        if (!this.seen) {
            this.seen = true;
            return;
        }
        if (!this.started)
            return;
        // one at a time is the player; more at once, the game laid them: «Mostra la soluzione»
        if (down.length > 1) {
            if (solved)
                this.leave("solution_shown");
            return;
        }
        for (const { name, since } of down) {
            const attempt = (this.tries.get(name) ?? 0) + 1;
            this.tries.set(name, attempt);
            this.tell("piece_placed", { piece: name, piece_seconds: Math.round(Math.max(0, since - this.lastMs) / 1000), attempt });
            this.lastMs = Math.max(this.lastMs, since);
        }
        if (solved) {
            this.tell("level_win");
            this.over = this.won = true;
        }
    }
    /** Left, for now (the page out of view) or for good. After a game finished: what comes next. */
    leave(to) {
        if (this.won && to !== "page" && to !== "solution_shown")
            this.next(to);
        if (!this.running)
            return;
        if (!this.away)
            this.tell("level_leave", { left_for: to });
        this.away = to === "page" || to === "other_figure"; // the pieces are kept: it may be found again
        this.over = !this.away;
    }
    /** The page is in view again: that was not the end. The same numbers as when it was left, to be subtracted. */
    back() {
        if (!this.running || !this.away)
            return;
        this.away = false;
        this.tell("level_return");
    }
    next(choice) {
        if (!this.won || this.answered)
            return;
        this.answered = choice !== "close"; // the figure looked at, then maybe another game
        this.tell("level_next", { next_choice: choice });
    }
    save() {
        const { facts, hints, started, away, over, won, answered, placed, lastMs } = this;
        return { facts, ms: this.watch.ms, hints, started, away, over, won, answered, placed, lastMs, places: [...this.places], tries: [...this.tries] };
    }
    /** The game of `save`, on its way again. */
    static resume({ facts, ms, places, tries, ...rest }, send) {
        const log = new PlayLog(facts, send);
        Object.assign(log, rest, { places: new Map(places), tries: new Map(tries), seen: true });
        log.watch.set(ms);
        return log;
    }
}
