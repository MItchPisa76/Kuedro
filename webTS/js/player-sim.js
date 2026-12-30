// A player who does not know the figure, simulated: how many pieces it tries before the figure is finished. No page
// (tests/player-sim.test.mjs); run by sim-worker.ts, away from the page.
// It fills the cube with the fewest ways to be covered, with one of them at random, and takes the piece back when a hole
// is left that no pieces can fill. Always the same games, so a figure has always the same number.
import { Game, partialProblem } from "./game.js?v=f18afb2b84";
import { LEVEL } from "./level-data.js?v=f18afb2b84";
/** To be raised when anything here changes the numbers: those kept in the browsers are worked out again. */
export const SIM_VERSION = 1;
/** Games of each figure (the number is their median) and pieces tried before giving one up. */
export const GAMES = 21, MOST = 30000;
/** A generator of random numbers that starts from a seed (mulberry32). */
function random(seed) {
    let s = seed;
    return () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
}
/** The pieces tried in the median game; MOST when most games were given up. */
export function simulatedTries(cells) {
    const n = cells.length;
    const { rows, meta } = partialProblem(new Game(LEVEL, { name: "", level: 0, solutions: 0, cells, solution: null }), []);
    const places = rows.map((row) => row.filter((c) => c < n)), piece = meta.map((m) => m.pi);
    const at = new Map(cells.map((c, i) => [c.join(), i]));
    const near = cells.map((c) => [0, 1, 2].flatMap((axis) => [-1, 1].map((d) => at.get(c.map((v, i) => (i === axis ? v + d : v)).join())))
        .filter((i) => i !== undefined));
    const full = new Uint8Array(n), met = new Uint8Array(n), zone = new Int32Array(n), ways = new Int32Array(n);
    /** Zones of 5 cubes each, one time 4 (the square piece). */
    const fillable = () => {
        met.set(full);
        let fours = 0;
        for (let from = 0; from < n; from++) {
            if (met[from])
                continue;
            let size = 1;
            zone[0] = from;
            met[from] = 1;
            for (let i = 0; i < size; i++)
                for (const c of near[zone[i]])
                    if (!met[c]) {
                        met[c] = 1;
                        zone[size++] = c;
                    }
            if (size % 5 === 4)
                fours++;
            else if (size % 5)
                return false;
        }
        return fours <= 1;
    };
    const play = (chance) => {
        let tries = 0;
        full.fill(0);
        /** open: the places still free, of pieces still to put; true: finished, or given up. */
        const go = (open, empty) => {
            if (!empty || tries >= MOST)
                return true;
            ways.fill(0);
            for (const r of open)
                for (const c of places[r])
                    ways[c]++;
            let hardest = -1;
            for (let c = 0; c < n; c++)
                if (!full[c] && (hardest < 0 || ways[c] < ways[hardest]))
                    hardest = c;
            if (!ways[hardest])
                return false;
            const choices = open.filter((r) => places[r].includes(hardest)).map((r) => ({ r, order: chance() })).sort((a, b) => a.order - b.order);
            for (const { r } of choices) {
                if (tries >= MOST)
                    return true;
                tries++;
                for (const c of places[r])
                    full[c] = 1;
                if (fillable() && go(open.filter((o) => piece[o] !== piece[r] && places[o].every((c) => !full[c])), empty - places[r].length))
                    return true;
                for (const c of places[r])
                    full[c] = 0;
            }
            return false;
        };
        // no solution at all: as hard as it gets
        return go(rows.map((_, i) => i), n) ? tries : MOST;
    };
    const games = Array.from({ length: GAMES }, (_, i) => play(random(i + 1))).sort((a, b) => a - b);
    return games[GAMES >> 1];
}
