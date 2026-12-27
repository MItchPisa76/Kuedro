export const CAT = {
    /** the most pieces it throws about in a visit */
    pieces: 5,
    /** seconds of each part of the visit, in order */
    seconds: { arrive: 1.9, jumpUp: 0.6, mischief: 1.3, jumpDown: 0.6, leave: 1.7 },
    /** when the paw hits the pieces, in seconds from the landing on the figure */
    strike: 0.75,
    /** seconds to run away when the player is back before it has done anything */
    flee: 1.2,
    /** limits of `catAfter`, seconds */
    after: { min: 30, max: 600 },
};
const REST = { step: 0, paw: 0, turn: 0, crouch: 0, pitch: 0, back: false };
const STEPS = 5; // cycles of the legs in a run from the edge of the screen
const lerp = (a, b, u) => a + (b - a) * u;
/** A bump: 0 at a and b, 1 halfway. */
const bump = (t, a, b) => (t > a && t < b ? Math.sin((Math.PI * (t - a)) / (b - a)) : 0);
/** A jump from height a to b, over both. */
const jump = (u, a, b, over) => lerp(a, b, u) + 4 * over * u * (1 - u);
const S = CAT.seconds;
const LANDS = S.arrive + S.jumpUp, LEAVES = LANDS + S.mischief;
/** Seconds from the start of the visit to the blow, and to its end. */
export const STRIKE_AT = LANDS + CAT.strike, VISIT = LEAVES + S.jumpDown + S.leave;
/** The cat t seconds after the start of the visit; null when it is gone. */
export function catPose(t, { far, near, top }) {
    const over = near * 0.35;
    if (t < S.arrive) {
        const u = t / S.arrive;
        return { ...REST, x: lerp(-far, -near, u), y: 0, step: u * STEPS };
    }
    if (t < LANDS) {
        const u = (t - S.arrive) / S.jumpUp;
        return { ...REST, x: lerp(-near, 0, u), y: jump(u, 0, top, over), pitch: 0.6 * (1 - 2 * u) };
    }
    if (t < LEAVES) {
        const s = t - LANDS;
        return { ...REST, x: 0, y: top, turn: bump(s, 0, S.mischief), crouch: bump(s, 0, 0.3), paw: bump(s, 0.3, CAT.strike + 0.2) };
    }
    if (t < LEAVES + S.jumpDown) {
        const u = (t - LEAVES) / S.jumpDown;
        return { ...REST, x: lerp(0, near, u), y: jump(u, top, 0, over), pitch: 0.6 * (1 - 2 * u) };
    }
    if (t < VISIT) {
        const u = (t - LEAVES - S.jumpDown) / S.leave;
        return { ...REST, x: lerp(near, far, u), y: 0, step: u * STEPS };
    }
    return null;
}
/** The cat t seconds after being sent away from a pose: down to the floor and back where it came from. */
export function fleePose(t, from, { far }) {
    const u = t / CAT.flee;
    return u < 1 ? { ...REST, x: lerp(from.x, -far, u), y: from.y * Math.max(0, 1 - (3 * u) ** 2), step: u * STEPS, back: true } : null;
}
/** The pieces it can throw about: well placed in the figure, not fixed and not in the player's hand. */
export const catPrey = (game, spared) => game.pieces.filter((p) => p.onBoard && p.state === "ok" && !spared(p));
/**
 * Throws some of these pieces round the figure, turned as it comes; one that has no room goes back to the tray.
 * score: which places are better (as in game.parkSpot). One change of the game, so one «Annulla» puts all back.
 */
export function scatter(game, prey, score, rng = Math.random) {
    const left = prey.slice(), hit = [];
    while (left.length && hit.length < CAT.pieces)
        hit.push(...left.splice(Math.floor(rng() * left.length), 1));
    for (const p of hit) {
        const spot = game.parkSpot(p, game.occupancy(p), (cells) => score(cells) + rng() * 250);
        if (spot) {
            p.pos = spot.pos;
            p.rot = spot.rot;
        }
        else
            p.onBoard = false;
    }
    if (hit.length)
        game.emit();
    return hit;
}
