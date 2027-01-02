// How hard a figure is, from 0 to 100 points, in one of four ways (METHODS). No page, no database
// (tests/difficulty.test.mjs); shown on the cards of the menu (app/difficulty-badges.ts).
// Zones (zonesOf), the way a person sees the shape:
// - a zone of 5 cubes that hangs by a thread and has the shape of a piece is seen at once: it costs nothing;
// - what remains is the chaos: the more cubes, and the more ways to cover each one, the harder;
// - a flat figure is simpler than one with layers.
// Tries: how many pieces a simulated player tries before finishing it (player-sim.ts).
// Both: halfway between the two. Times: how long real players take (play-times.ts); the zones, until there are enough games.
// A solution already begun (pointsLeft): the points of its figure, less the more of the chaos the pieces laid take away.
// All the numbers to adjust are in RULES.
import { Game, partialProblem } from "./game.js?v=6295334295";
import { msg } from "./i18n.js?v=6295334295";
import { LEVEL } from "./level-data.js?v=6295334295";
export const RULES = {
    /** A zone is isolated when no more than this many faces of its cubes touch the rest. */
    threads: 2,
    /** The chaos that gives 0 points and the one that gives 100: mean of log2(ways to cover a cube), an isolated one being 0. */
    calm: 3, wild: 9.5,
    /** Points taken off a figure all flat; in proportion if only a part is. */
    flat: 20,
    /** Pieces tried by the simulated player that give 0 points and 100; in between it goes by how many times as many. */
    tries: [100, 30000],
    /** The same for the seconds a real player takes for each piece. */
    pace: [5, 300],
    /** A solution begun: its points fall with this power of the chaos left; below 1 they fall slowly at first. */
    left: 0.5,
    /** The points where the second, the third and the fourth level begin. */
    steps: [40, 65, 85],
};
/** The levels, from the easiest (in Italian: the game calls `t` on them). */
export const LEVELS = [msg("Facile"), msg("Media"), msg("Difficile"), msg("Molto difficile")];
export const METHODS = ["zones", "both", "tries", "times"];
/** The place in LEVELS. */
export const levelOf = (points) => RULES.steps.filter((s) => points >= s).length;
const inRange = (points) => Math.round(Math.min(100, Math.max(0, points)));
const onScale = (value, [from, to]) => inRange((Math.log(value / from) / Math.log(to / from)) * 100);
/** The points of a figure. */
export function pointsBy(method, { zones, tries, pace }) {
    if (method === "times" && pace)
        return onScale(pace, RULES.pace);
    if (method === "zones" || method === "times" || tries === null)
        return zones;
    const played = onScale(tries, RULES.tries);
    return method === "tries" ? played : inRange((zones + played) / 2);
}
/** The cells that touch each cell, along each axis. */
function touching(cells) {
    const at = new Map(cells.map((c, i) => [c.join(), i]));
    return cells.map((c) => [0, 1, 2].map((axis) => [-1, 1]
        .map((d) => at.get(c.map((v, i) => (i === axis ? v + d : v)).join())).filter((i) => i !== undefined)));
}
/** Whether the pieces can still fill what is left: zones of 5 cubes each, one time 4 (the square piece). */
function fillable(left, near) {
    const met = new Set();
    let fours = 0;
    for (const from of left) {
        if (met.has(from))
            continue;
        const zone = [from];
        met.add(from);
        for (const c of zone)
            for (const n of near[c])
                if (left.has(n) && !met.has(n)) {
                    met.add(n);
                    zone.push(n);
                }
        if (zone.length % 5 === 4)
            fours++;
        else if (zone.length % 5)
            return false;
    }
    return fours <= 1;
}
/** The chaos of some cubes, and the pieces of their isolated zones. may: which ways of laying a piece count; all, if missing. */
function chaosOf(cells, axes, may = () => true) {
    const game = new Game(LEVEL, { name: "", level: 0, solutions: 0, cells, solution: null });
    const near = axes.map((a) => a.flat());
    const { rows, meta } = partialProblem(game, []);
    let places = rows.map((row, i) => ({ piece: meta[i].pi, cells: row.filter((c) => c < cells.length), may: may(meta[i]) })).filter((p) => p.may); // the piece has a column too
    const left = new Set(cells.keys()), seen = [];
    // the isolated zones, from the one held by fewest faces; without one, others may come out
    const threads = (zone) => zone.reduce((s, c) => s + near[c].filter((n) => left.has(n) && !zone.includes(n)).length, 0);
    const comesOff = (zone) => {
        for (const c of zone)
            left.delete(c);
        const fine = fillable(left, near);
        for (const c of zone)
            left.add(c);
        return fine;
    };
    for (;;) {
        const zone = places.map((p) => ({ ...p, held: threads(p.cells) })).filter((p) => p.held <= RULES.threads)
            .sort((a, b) => a.held - b.held).find((p) => comesOff(p.cells));
        if (!zone)
            break;
        seen.push(game.pieces[zone.piece].name);
        for (const c of zone.cells)
            left.delete(c);
        places = places.filter((p) => p.piece !== zone.piece && p.cells.every((c) => left.has(c)));
    }
    // the chaos of what is left, on all the cubes of the figure
    const ways = new Array(cells.length).fill(0);
    for (const p of places)
        for (const c of p.cells)
            ways[c]++;
    return { chaos: [...left].reduce((s, c) => s + Math.log2(1 + ways[c]), 0), seen };
}
export function zonesOf(cells) {
    const axes = touching(cells), { chaos, seen } = chaosOf(cells, axes), mean = chaos / Math.max(1, cells.length);
    const flat = Math.max(...[0, 1, 2].map((axis) => axes.filter((a) => !a[axis].length).length)) / Math.max(1, cells.length);
    const raw = ((mean - RULES.calm) / (RULES.wild - RULES.calm)) * 100 - RULES.flat * flat;
    return { points: inRange(raw), seen, flat, chaos };
}
/** The points of a solution begun, from those of its figure: never more, and the same with nothing laid. */
export function pointsLeft(points, whole, { cells, pieces, jollyForm }) {
    const { chaos } = chaosOf(cells, touching(cells), ({ pi, formIndex }) => pieces.includes(pi) && (jollyForm === null || formIndex === null || formIndex === jollyForm));
    return inRange(points * Math.min(1, chaos / Math.max(1, whole)) ** RULES.left);
}
