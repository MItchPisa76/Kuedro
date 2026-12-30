// How a game is played, as events for the statistics: started, each piece in place, finished, left, found again, what comes after.
// Without the page (tested in tests/play-log.test.mjs): app/play-stats.ts says what happens in the game, analytics.ts sends.
// What each event is for, and how to read them in Google Analytics: ANALYTICS.md. A new event or parameter goes there too.
import { Stopwatch } from "./stopwatch.js";

export type Params = Record<string, string | number>;
export type Send = (event: string, params: Params) => void;
/** What does not change in a game. mode: a challenge, the pieces of a photo, or the empty figure; controls: how the pieces are moved. */
export interface GameFacts { level: string; mode: "challenge" | "photo" | "free"; laid: number; pieces: number; controls: string }
/** A piece now: where it lies (null: not in its place), and whether it is still in the player's hand. */
export interface PieceNow { name: string; place: string | null; held: boolean }
/** What ends a game not finished, or interrupts it: the page left (or only out of view), another game, another figure, the solution shown. */
export type LeftFor = "page" | "new_game" | "other_figure" | "solution_shown";
/** The choice after «Risolto!». */
export type Next = "same" | "fewer" | "empty" | "new_game" | "other_figure" | "close";

/** The time played, in a few groups that sort by themselves. */
const BANDS: [number, string][] = [[60, "00-01 min"], [120, "01-02 min"], [300, "02-05 min"], [600, "05-10 min"], [1200, "10-20 min"], [2400, "20-40 min"]];
export const timeBand = (seconds: number) => BANDS.find(([to]) => seconds < to)?.[1] ?? "40+ min";
const two = (n: number) => String(n).padStart(2, "0"); // text that sorts: «04» before «10»

/** What is kept to go on after a reload. */
export interface Saved {
  facts: GameFacts; ms: number; hints: number; started: boolean; away: boolean; over: boolean; won: boolean; answered: boolean;
  placed: number; lastMs: number; places: [string, string][]; tries: [string, number][];
}

export class PlayLog {
  private watch = new Stopwatch();
  /** the first move made: only from then on is it a game */
  private started = false;
  /** told as left, not found again yet */
  private away = false;
  /** finished, or left for good */
  private over = false;
  private won = false;
  /** the board was looked at once: what was already there is not a move */
  private seen = false;
  /** what comes after the end was told */
  private answered = false;
  private hints = 0;
  /** pieces in their place, the ones laid at the start too */
  private placed: number;
  /** when the last piece went in its place */
  private lastMs = 0;
  /** where each piece was put last, and how many different places it had */
  private places = new Map<string, string>();
  private tries = new Map<string, number>();
  /** where each piece is now, and since when */
  private now = new Map<string, { place: string | null; since: number }>();

  constructor(readonly facts: GameFacts, private send: Send) { this.placed = facts.laid; }

  private get running() { return this.started && !this.over; }
  private params(): Params {
    const seconds = Math.round(this.watch.ms / 1000);
    return { ...this.startParams(), pieces_placed: two(this.placed), seconds, time_band: timeBand(seconds), hints: this.hints };
  }
  private tell(event: string, more: Params = {}) { this.send(event, { ...this.params(), ...more }); }

  /** The time passes only when `playing`: page in view, no menu, the player there. */
  tick(now: number, playing: boolean) { this.watch.tick(now, playing && this.running); }
  /** The first move, or «Gioca». */
  start() {
    if (this.started || this.over) return;
    this.started = true;
    this.send("level_start", this.startParams());
  }
  private startParams(): Params {
    const { level, mode, laid, controls } = this.facts;
    return { level_name: level, play_mode: mode, pieces_start: two(laid), controls };
  }
  /** The player has just agreed to the statistics: the game going on is told from its start. */
  announce() { if (this.running) this.send("level_start", this.startParams()); }
  hint() { if (this.running) this.hints++; }

  /** The pieces of the player (not the fixed ones) as they are now. */
  board(pieces: PieceNow[], solved: boolean) {
    const ms = this.watch.ms, down: { name: string; place: string; since: number }[] = [];
    for (const { name, place, held } of pieces) {
      let was = this.now.get(name);
      if (!was || was.place !== place) this.now.set(name, (was = { place, since: ms }));
      if (place && !held && this.places.get(name) !== place) down.push({ name, place, since: was.since });
    }
    if (this.over) return;
    const inPlace = pieces.filter((p) => p.place && !p.held).length;
    this.placed = this.facts.pieces - pieces.length + inPlace;
    for (const p of down) this.places.set(p.name, p.place);
    if (!this.seen) { this.seen = true; return; }
    if (!this.started) return;
    // one at a time is the player; more at once, the game laid them: «Mostra la soluzione»
    if (down.length > 1) { if (solved) this.leave("solution_shown"); return; }
    for (const { name, since } of down) {
      const attempt = (this.tries.get(name) ?? 0) + 1;
      this.tries.set(name, attempt);
      this.tell("piece_placed", { piece: name, piece_seconds: Math.round(Math.max(0, since - this.lastMs) / 1000), attempt });
      this.lastMs = Math.max(this.lastMs, since);
    }
    if (solved) { this.tell("level_win"); this.over = this.won = true; }
  }

  /** Left, for now (the page out of view) or for good. After a game finished: what comes next. */
  leave(to: LeftFor) {
    if (this.won && to !== "page" && to !== "solution_shown") this.next(to);
    if (!this.running) return;
    if (!this.away) this.tell("level_leave", { left_for: to });
    this.away = to === "page" || to === "other_figure"; // the pieces are kept: it may be found again
    this.over = !this.away;
  }
  /** The page is in view again: that was not the end. The same numbers as when it was left, to be subtracted. */
  back() {
    if (!this.running || !this.away) return;
    this.away = false;
    this.tell("level_return");
  }
  next(choice: Next) {
    if (!this.won || this.answered) return;
    this.answered = choice !== "close"; // the figure looked at, then maybe another game
    this.tell("level_next", { next_choice: choice });
  }

  save(): Saved {
    const { facts, hints, started, away, over, won, answered, placed, lastMs } = this;
    return { facts, ms: this.watch.ms, hints, started, away, over, won, answered, placed, lastMs, places: [...this.places], tries: [...this.tries] };
  }
  /** The game of `save`, on its way again. */
  static resume({ facts, ms, places, tries, ...rest }: Saved, send: Send): PlayLog {
    const log = new PlayLog(facts, send);
    Object.assign(log, rest, { places: new Map(places), tries: new Map(tries), seen: true });
    log.watch.set(ms);
    return log;
  }
}
