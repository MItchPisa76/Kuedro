import { key } from "./game.js?v=b9f48ae0b9";
import { msg } from "./i18n.js?v=b9f48ae0b9";
export const VISITOR = {
    /** limits of the wait before it comes, seconds */
    after: { min: 30, max: 600 },
    /** its run, in lengths of its body per second, and when it runs away */
    speed: 3.6, flee: 9,
    /** seconds of a jump, of a blow with the paw, and when in the blow the paw lands */
    jump: 0.6, blow: 1.15, lands: 0.7,
    /** before the blow: seconds it sniffs the piece, then scratches it */
    sniff: 1.4, scratch: 1.4,
    /** how often a piece hit alone is taken away (back to the tray) rather than moved */
    take: 0.4,
    /** sent away, how long it stays out before it comes back to hiss at the pointer, and how long it hisses, seconds */
    out: 0.8, hiss: 1.9,
    /** an ambush: seconds it crouches, ready to leap */
    lurk: 0.55,
    /** how far before it the raised paw gets, in lengths of its body */
    paw: 0.6,
    /** seconds without the player doing anything before it plays with the pieces for real, and how far it pushes them (cells
     *  from the figure): beyond, they go back to the tray */
    quiet: 12, reach: 4,
};
/** The mode that takes one of the others at random at each visit. */
export const ANY_MODE = { id: "caso", label: msg("A caso"), title: msg("Ogni volta una modalità diversa") };
/** What the setting of the mode can be, for ⚙. */
export const modeChoices = (p) => [ANY_MODE, ...p.modes];
export const modeOf = (p, id, rng = Math.random) => p.modes.find((m) => m.id === id) ?? p.modes[Math.floor(rng() * p.modes.length)];
const mix = (a, b, u) => a + (b - a) * u;
/** A bump: 0 at a and b, 1 halfway. */
const bump = (t, a, b) => (t > a && t < b ? Math.sin((Math.PI * (t - a)) / (b - a)) : 0);
/** From 0 up to 1 and back, staying there. */
const hold = (u, edge) => Math.min(1, u / edge, (1 - u) / edge);
/** The angle from a to b the short way. */
const shortest = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Looking from a place to another. */
const toward = (a, b) => Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
/** An animal on its visit. The modes use swipe, groom, rest, pause, play, down; `step` moves it. */
export class Visitor {
    world;
    rng;
    pose;
    /** the piece it is standing on */
    stand = null;
    fled = false;
    /** a click it answers to at once (react), and what it was doing, to go back to it */
    call = null;
    answer = null;
    paused = null;
    offended = false; // sent away, it is to come back once
    acts;
    act = null;
    t = 0;
    constructor(world, pick, rng = Math.random) {
        this.world = world;
        this.rng = rng;
        this.pose = { at: this.door(-1), yaw: 0, step: 0, pitch: 0, paw: 0, crouch: 0, turn: 0, groom: 0, rest: 0, sniff: 0, scratch: 0, hiss: 0 };
        this.pose.yaw = toward(this.pose.at, [0, 0, 0]);
        this.acts = this.life(pick);
    }
    /** Its trick, then near the figure until it is time for another one; it goes when it is not to stay. */
    *life(pick) {
        do
            yield* pick().visit(this);
        while (yield* this.stay());
        yield* this.leave();
    }
    /** dt seconds later; false when it has gone. held: the blow waits (the player is moving a piece). */
    step(dt, held = false) {
        if (this.call && !this.act?.air) {
            this.paused ??= { act: this.act, t: this.t, at: this.pose.at, yaw: this.pose.yaw, on: this.stand };
            this.answer = this.call();
            this.call = this.act = null;
        }
        while (!this.act) {
            const next = (this.answer ?? this.acts).next();
            if (!next.done) {
                this.act = next.value;
                this.t = 0;
            }
            else if (!this.answer)
                return false;
            else { // back to what it was doing
                ({ act: this.act, t: this.t } = this.paused);
                this.answer = this.paused = null;
            }
        }
        const act = this.act, was = this.t, event = act.event;
        this.t = Math.min(act.seconds, was + dt);
        if (event && was < event.at && this.t >= event.at) {
            if (held)
                this.t = was;
            else
                event.run();
        }
        const { yaw, ...rest } = { step: 0, pitch: 0, paw: 0, crouch: 0, turn: 0, groom: 0, rest: 0, sniff: 0, scratch: 0, hiss: 0, yaw: this.pose.yaw, ...act.pose(this.t / act.seconds) };
        this.pose = { at: this.pose.at, ...rest, yaw: this.pose.yaw + shortest(this.pose.yaw, yaw) * (1 - Math.exp(-dt * 12)) };
        if (this.t >= act.seconds)
            this.act = null;
        return true;
    }
    /** Sent away: down and off, by the nearer side. offended: then it comes back once, hisses at the pointer and runs away again. */
    flee(offended = false) {
        if (this.fled && (offended || !this.offended))
            return;
        this.fled = true;
        this.offended = offended;
        this.stand = null;
        this.act = this.call = this.answer = this.paused = null;
        this.acts = this.flight();
    }
    /** A click far from it: it crouches and leaps there (the place to land on, and the point to fall upon). Then it goes back to what it was doing. */
    pounce(to, point) { this.react(() => this.ambush(to, point)); }
    /** A click near it: it hisses at that point. */
    spit(point) { this.react(() => this.hissing(() => point)); }
    react(what) {
        if (this.fled)
            return;
        this.call = function* () {
            yield* what();
            const back = this.paused;
            yield* this.go(back);
            yield { seconds: 0.35, pose: () => ({ yaw: back.yaw }) }; // looking where it was looking
        }.bind(this);
    }
    *ambush(to, point) {
        const yaw = toward(this.pose.at, point), { at } = this.pose;
        yield { seconds: VISITOR.lurk, pose: (u) => ({ yaw: yaw + 0.16 * Math.sin(u * 22), crouch: 1.5 * Math.min(1, u * 4) }) };
        this.stand = null;
        // over the figure, when it is in between
        const long = Math.hypot(to[0] - at[0], to[2] - at[2]), u = long ? Math.min(1, Math.max(0, -(at[0] * (to[0] - at[0]) + at[2] * (to[2] - at[2])) / long ** 2)) : 0;
        const across = !this.world.clear() && u > 0 && u < 1 && Math.hypot(mix(at[0], to[0], u), mix(at[2], to[2], u)) < this.world.near * 0.8;
        yield this.jump(to, Math.min(0.75, Math.max(across ? 0.7 : 0.35, long / (this.world.size * VISITOR.flee))), across ? Math.max(0, this.world.height * 1.15 - (at[1] + to[1]) / 2) : 0);
        const end = toward(this.pose.at, point);
        yield { seconds: 0.9, pose: (v) => ({ yaw: end, scratch: hold(v, 0.15), crouch: 0.8 * hold(v, 0.15) }) };
    }
    *hissing(point) {
        yield { seconds: VISITOR.hiss, event: { at: 0.2, run: () => this.world.hiss() }, pose: (u) => ({ yaw: toward(this.pose.at, point()), hiss: hold(u, 0.12) }) };
    }
    *flight() {
        yield this.run(this.door(this.side()), VISITOR.flee);
        if (!this.offended)
            return;
        yield { seconds: VISITOR.out, pose: () => ({}) };
        yield this.run(this.world.facing());
        yield* this.hissing(() => this.world.pointer());
        yield this.run(this.door(this.side()), VISITOR.flee);
    }
    // ---- what a mode can make it do
    /** Goes to a placed piece, sniffs it, scratches it, then hits it with the paw: it flies, and with it the nearest ones, up to n. False when there is none. */
    *swipe(n) {
        const to = this.world.target();
        if (!to)
            return false;
        yield* this.go(to);
        yield* this.work(to, () => this.world.hit(n, to.piece, this.stand));
        return true;
    }
    /** Sits and washes its face. */
    *groom(seconds) { yield { seconds, pose: (u) => ({ groom: hold(u, 0.15), turn: hold(u, 0.15) }) }; }
    /** Lies down for a nap. */
    *rest(seconds) { yield { seconds, pose: (u) => ({ rest: hold(u, 0.15), turn: hold(u, 0.15) * 0.5 }) }; }
    /** Between a piece and the next: a wash or a nap. */
    *pause() { yield* this.rng() < 0.5 ? this.groom(4) : this.rest(5); }
    /** Plays with the pieces round the figure, one after the other with a pause between, until all are back in it (or in the tray). */
    *play() { while (yield* this.tease())
        if (this.world.toy(null))
            yield* this.pause(); }
    toy = null;
    /** Goes to a loose piece, not the one of before if there are others, and hits it. False when there is none. */
    *tease() {
        const to = this.world.toy(this.toy);
        if (!to)
            return false;
        this.toy = to.piece;
        yield* this.go(to);
        yield* this.work(to, () => this.world.tease(to.piece));
        return true;
    }
    /** What it does to a piece once beside it: sniffs it, scratches it, then the blow. */
    *work({ piece, aim }, run) {
        const yaw = toward(this.pose.at, aim);
        yield { seconds: VISITOR.sniff, pose: (u) => ({ yaw, sniff: hold(u, 0.2) }) };
        yield { seconds: VISITOR.scratch, event: { at: 0.15, run: () => this.world.scratch(piece) }, pose: (u) => ({ yaw, scratch: hold(u, 0.15) }) };
        yield this.blow(run, aim);
    }
    /** To the place to hit a piece from, wherever it is: on the floor round the figure, up and down with a jump. */
    *go({ at, on }) {
        const { near, size } = this.world, here = () => Math.hypot(at[0] - this.pose.at[0], at[2] - this.pose.at[2]);
        if (at[1] > 0.01) {
            if (this.pose.at[1] < 0.01 && here() > size)
                yield this.run(this.round(at, near)); // under it, then up
        }
        else
            yield* this.down(at);
        this.stand = on;
        if (Math.abs(at[1] - this.pose.at[1]) > 0.01)
            yield this.jump(at);
        else if (here() > 0.01)
            yield at[1] > 0.01 ? this.jump(at) : this.run(at);
    }
    /**
     * Near the figure, washing or resting; when the player leaves it alone it plays with a loose piece, then rests again. True when it is time
     * for another trick, false when it is to go.
     */
    *stay() {
        for (;;) {
            if (!this.world.stays())
                return false;
            if (this.world.again())
                return true;
            yield* this.down();
            const nook = this.world.nook();
            if (Math.hypot(nook[0] - this.pose.at[0], nook[2] - this.pose.at[2]) > this.world.size * 0.7)
                yield this.run(nook);
            yield { seconds: 1.5, pose: (u) => ({ turn: hold(u, 0.3) }) }; // looks at the player
            yield* this.pause();
            if (this.world.quiet())
                yield* this.tease();
        }
    }
    /** Off the figure, to the floor on the side of `to` (right below, if the figure is empty). */
    *down(to = this.pose.at) {
        this.stand = null;
        if (this.pose.at[1] > 0.01)
            yield this.jump(this.world.clear() ? [this.pose.at[0], 0, this.pose.at[2]] : this.round(to, this.world.near));
    }
    /** Down, and out of the screen. */
    *leave() {
        yield* this.down();
        yield this.run(this.door(this.side()));
    }
    // ---- the places and the acts they are made of
    /** Which side of the screen is nearer: 1 the one it goes toward, -1 the one it came from. */
    side() { const { way } = this.world, [x, , z] = this.pose.at; return x * way[0] + z * way[1] >= 0 ? 1 : -1; }
    door(side) { const { way, far } = this.world; return [way[0] * far * side, 0, way[1] * far * side]; }
    /** On the floor, that far from the middle of the figure, on the side of a place. */
    round([x, , z], far) { const r = Math.hypot(x, z), { way } = this.world; return r > 0.01 ? [x / r * far, 0, z / r * far] : [way[0] * far, 0, way[1] * far]; }
    /** Over the floor, going round the figure (down to the floor first, if it was up). */
    run(to, speed = VISITOR.speed) {
        const from = this.pose.at, { size, near } = this.world;
        const r0 = Math.hypot(from[0], from[2]), r1 = Math.hypot(to[0], to[2]), a1 = Math.atan2(to[2], to[0]);
        const a0 = r0 < size / 2 ? a1 : Math.atan2(from[2], from[0]), turn = shortest(a0, a1);
        // on the way round it keeps off the corners of the figure
        const wide = Math.max(0, near - Math.min(r0, r1)) * Math.min(1, Math.abs(turn));
        // from the middle of the figure there is no angle to follow, and an empty one is not in the way: straight
        const straight = r0 < size / 2 || this.world.clear();
        const place = (u) => {
            const y = from[1] * Math.max(0, 1 - (3 * u) ** 2);
            if (straight)
                return [mix(from[0], to[0], u), y, mix(from[2], to[2], u)];
            const r = mix(r0, r1, u) + wide * Math.sin(Math.PI * u), a = a0 + turn * u;
            return [r * Math.cos(a), y, r * Math.sin(a)];
        };
        const long = straight ? Math.hypot(to[0] - from[0], to[2] - from[2]) : Math.abs(r1 - r0) + Math.abs(turn) * (r0 + r1) / 2 + wide;
        return {
            seconds: Math.max(0.25, long / (size * speed)),
            pose: (u) => {
                const v = Math.min(u, 0.99);
                this.pose.at = place(u);
                return { step: long / size * u * 0.9, yaw: toward(place(v), place(v + 0.01)) };
            },
        };
    }
    jump(to, seconds = VISITOR.jump, clears = 0) {
        const from = this.pose.at, over = Math.max(this.world.size * 0.6, clears);
        return {
            seconds, air: true,
            pose: (u) => {
                this.pose.at = [mix(from[0], to[0], u), mix(from[1], to[1], u) + 4 * over * u * (1 - u), mix(from[2], to[2], u)];
                return { pitch: 0.6 * (1 - 2 * u), yaw: toward(from, to) };
            },
        };
    }
    blow(run, aim) {
        const yaw = toward(this.pose.at, aim);
        return {
            seconds: VISITOR.blow, event: { at: VISITOR.lands, run },
            pose: (u) => { const t = u * VISITOR.blow; return { yaw, crouch: bump(t, 0, 0.3), paw: bump(t, 0.25, VISITOR.lands + 0.2) }; },
        };
    }
}
// ---- what it does to the pieces
/** The pieces it can throw about: well placed in the figure, not fixed and not in the player's hand. */
export const preyOf = (game, spared) => game.pieces.filter((p) => p.onBoard && p.state === "ok" && !spared(p));
const damageOf = (piece) => ({ piece, pos: piece.pos.slice(), rot: piece.rot, formIndex: piece.formIndex });
/**
 * Throws the first `most` of these pieces round the figure, turned as it comes; one that has no room, or is taken away (take: how often), goes back to the
 * tray. score: which places are better (as in game.parkSpot). One change of the game.
 */
export function scatter(game, prey, most, score, rng = Math.random, take = 0) {
    const hit = prey.slice(0, most).map(damageOf);
    for (const d of hit) {
        const p = d.piece;
        const spot = rng() > 1 - take ? null : game.parkSpot(p, game.occupancy(p), (cells) => score(cells) + rng() * 250);
        if (spot) {
            p.pos = spot.pos;
            p.rot = spot.rot;
        }
        else {
            p.onBoard = false;
            d.inTray = true;
        }
    }
    if (hit.length)
        game.emit();
    return hit;
}
/** Pushes a loose piece a cell or two away from the figure; too far, with no room there, or taken away (VISITOR.take), it goes back to the tray. One change of the game. */
export function push(game, p, rng = Math.random) {
    const d = damageOf(p), cells = p.worldCells(), occ = game.occupancy(p);
    // away from the figure, along the side it is on
    const out = [0, 2].map((i) => cells.reduce((s, c) => s + c[i], 0) / cells.length - (game.dims[i] - 1) / 2);
    const dir = Math.abs(out[0]) >= Math.abs(out[1]) ? [Math.sign(out[0]) || 1, 0, 0] : [0, 0, Math.sign(out[1])];
    const taken = rng() > 1 - VISITOR.take, steps = rng() < 0.5 ? 1 : 2, pos = p.pos.map((v, i) => v + dir[i] * steps);
    if (!taken && p.worldCells(pos).every((c) => game.boxDistance(c) <= VISITOR.reach && !occ.has(key(c))))
        p.pos = pos;
    else {
        p.onBoard = false;
        d.inTray = true;
    }
    game.emit();
    return d;
}
/**
 * Puts back the pieces still out of the figure where their place is free, whatever the player did meanwhile
 * (a piece the player has put in the figure or in the tray stays there). Gives how many went back.
 */
export function repair(game, damage, spared) {
    let n = 0;
    for (const { piece: p, pos, rot, formIndex, inTray } of damage) {
        if ((p.onBoard ? p.state === "ok" : !inTray) || p.formIndex !== formIndex || spared(p))
            continue;
        const occ = game.occupancy(p);
        if (p.worldCells(pos, rot).some((c) => occ.has(key(c))))
            continue;
        p.pos = pos.slice();
        p.rot = rot;
        p.onBoard = true;
        n++;
    }
    if (n)
        game.emit();
    return n;
}
