import { key } from "./game.js?v=988f60a074";
export const VISITOR = {
    /** limits of the wait before it comes, seconds */
    after: { min: 30, max: 600 },
    /** its run, in lengths of its body per second, and when it runs away */
    speed: 3.6, flee: 9,
    /** seconds of a jump, of a blow with the paw, and when in the blow the paw lands */
    jump: 0.6, blow: 1.15, lands: 0.7,
    /** seconds without the player doing anything before it plays with the pieces for real, and how far it pushes them (cells
     *  from the figure): beyond, they go back to the tray */
    quiet: 12, reach: 4,
};
/** The mode that takes one of the others at random at each visit. */
export const ANY_MODE = { id: "caso", label: "A caso", title: "Ogni volta una modalità diversa" };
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
/** An animal on its visit. The modes use arrive, climb, swipe, groom, rest, pause, play, down; `step` moves it. */
export class Visitor {
    world;
    rng;
    pose;
    /** the piece it is standing on */
    stand = null;
    fled = false;
    acts;
    act = null;
    t = 0;
    constructor(world, pick, rng = Math.random) {
        this.world = world;
        this.rng = rng;
        this.pose = { at: this.door(-1), yaw: 0, step: 0, pitch: 0, paw: 0, crouch: 0, turn: 0, groom: 0, rest: 0 };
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
        if (!this.act) {
            const next = this.acts.next();
            if (next.done)
                return false;
            this.act = next.value;
            this.t = 0;
        }
        const act = this.act, was = this.t, event = act.event;
        this.t = Math.min(act.seconds, was + dt);
        if (event && was < event.at && this.t >= event.at) {
            if (held)
                this.t = was;
            else
                event.run();
        }
        const { yaw, ...rest } = { step: 0, pitch: 0, paw: 0, crouch: 0, turn: 0, groom: 0, rest: 0, yaw: this.pose.yaw, ...act.pose(this.t / act.seconds) };
        this.pose = { at: this.pose.at, ...rest, yaw: this.pose.yaw + shortest(this.pose.yaw, yaw) * (1 - Math.exp(-dt * 12)) };
        if (this.t >= act.seconds)
            this.act = null;
        return true;
    }
    /** Sent away: down and off, by the nearer side. */
    flee() {
        if (this.fled)
            return;
        this.fled = true;
        this.stand = null;
        this.act = null;
        this.acts = (function* (v) { yield v.run(v.door(v.side()), VISITOR.flee); })(this);
    }
    // ---- what a mode can make it do
    /** From out of the screen onto the figure. */
    *arrive() {
        yield this.run(this.foot(-1));
        yield* this.climb();
    }
    /** Onto the highest piece, if it is not there yet. */
    *climb() {
        const top = this.world.top();
        if (!top || top.piece === this.stand)
            return;
        this.stand = top.piece;
        yield this.jump(top.at);
    }
    /** A blow with the paw: up to n placed pieces fly. */
    *swipe(n) { yield this.blow(() => this.world.hit(n, this.stand), 1); }
    /** Sits and washes its face. */
    *groom(seconds) { yield { seconds, pose: (u) => ({ groom: hold(u, 0.15), turn: hold(u, 0.15) }) }; }
    /** Lies down for a nap. */
    *rest(seconds) { yield { seconds, pose: (u) => ({ rest: hold(u, 0.15), turn: hold(u, 0.15) * 0.5 }) }; }
    /** Between a piece and the next: a wash or a nap. */
    *pause() { yield* this.rng() < 0.5 ? this.groom(4) : this.rest(5); }
    /** Plays with the pieces round the figure, one after the other with a pause between, until all are back in it (or in the tray). */
    *play() {
        while (this.world.loose().length) {
            yield* this.tease();
            if (this.world.loose().length)
                yield* this.pause();
        }
    }
    toy = null;
    /** Goes to a loose piece, not the one of before if there are others, and hits it. */
    *tease() {
        const all = this.world.loose(), others = all.filter((l) => l.piece !== this.toy), from = others.length ? others : all;
        if (!from.length)
            return;
        const { piece, at } = from[Math.floor(this.rng() * from.length)];
        this.toy = piece;
        yield* this.down();
        // inside the empty figure, where it is seen best; else behind the piece
        const r = Math.hypot(at[0], at[2]) || 1, k = Math.max(0, r + this.world.size * (this.world.clear() ? -0.9 : 0.8)) / r;
        yield this.run([at[0] * k, 0, at[2] * k]);
        const yaw = toward(this.pose.at, at);
        yield this.blow(() => this.world.tease(piece), 0, yaw);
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
    /** Off the figure, to the floor on the other side (right below, if the figure is empty). */
    *down() {
        this.stand = null;
        if (this.pose.at[1] > 0.01)
            yield this.jump(this.world.clear() ? [this.pose.at[0], 0, this.pose.at[2]] : this.foot(1));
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
    foot(side) { const { way, near } = this.world; return [way[0] * near * side, 0, way[1] * near * side]; }
    /** Over the floor, going round the figure (down to the floor first, if it was up). */
    run(to, speed = VISITOR.speed) {
        const from = this.pose.at, { size } = this.world;
        const r0 = Math.hypot(from[0], from[2]), r1 = Math.hypot(to[0], to[2]), a1 = Math.atan2(to[2], to[0]);
        const a0 = r0 < size / 2 ? a1 : Math.atan2(from[2], from[0]), turn = shortest(a0, a1);
        // from the middle of the figure there is no angle to follow: straight
        const place = (u) => {
            const y = from[1] * Math.max(0, 1 - (3 * u) ** 2);
            if (r0 < size / 2)
                return [mix(from[0], to[0], u), y, mix(from[2], to[2], u)];
            const r = mix(r0, r1, u), a = a0 + turn * u;
            return [r * Math.cos(a), y, r * Math.sin(a)];
        };
        const long = Math.abs(r1 - r0) + Math.abs(turn) * (r0 + r1) / 2;
        return {
            seconds: Math.max(0.25, long / (size * speed)),
            pose: (u) => {
                const v = Math.min(u, 0.99);
                this.pose.at = place(u);
                return { step: long / size * u * 0.9, yaw: toward(place(v), place(v + 0.01)) };
            },
        };
    }
    jump(to) {
        const from = this.pose.at, over = this.world.size * 0.6;
        return {
            seconds: VISITOR.jump,
            pose: (u) => {
                this.pose.at = [mix(from[0], to[0], u), mix(from[1], to[1], u) + 4 * over * u * (1 - u), mix(from[2], to[2], u)];
                return { pitch: 0.6 * (1 - 2 * u), yaw: toward(from, to) };
            },
        };
    }
    /** turn: how much it looks at the player meanwhile. */
    blow(run, turn, yaw = this.pose.yaw) {
        return {
            seconds: VISITOR.blow, event: { at: VISITOR.lands, run },
            pose: (u) => { const t = u * VISITOR.blow; return { yaw, turn: turn * bump(u, 0, 1), crouch: bump(t, 0, 0.3), paw: bump(t, 0.25, VISITOR.lands + 0.2) }; },
        };
    }
}
// ---- what it does to the pieces
/** The pieces it can throw about: well placed in the figure, not fixed and not in the player's hand. */
export const preyOf = (game, spared) => game.pieces.filter((p) => p.onBoard && p.state === "ok" && !spared(p));
const damageOf = (piece) => ({ piece, pos: piece.pos.slice(), rot: piece.rot, formIndex: piece.formIndex });
/**
 * Throws up to `most` of these pieces round the figure, turned as it comes; one that has no room goes back to the
 * tray. The first of `prey` is the last to go. score: which places are better (as in game.parkSpot). One change of the game.
 */
export function scatter(game, prey, most, score, rng = Math.random) {
    const left = prey.slice(), hit = [];
    while (left.length && hit.length < most) {
        const [piece] = left.splice(left.length > 1 ? 1 + Math.floor(rng() * (left.length - 1)) : 0, 1);
        hit.push(damageOf(piece));
    }
    for (const d of hit) {
        const p = d.piece;
        const spot = game.parkSpot(p, game.occupancy(p), (cells) => score(cells) + rng() * 250);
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
/** Pushes a loose piece a cell or two away from the figure; too far, or with no room there, it goes back to the tray. One change of the game. */
export function push(game, p, rng = Math.random) {
    const d = damageOf(p), cells = p.worldCells(), occ = game.occupancy(p);
    // away from the figure, along the side it is on
    const out = [0, 2].map((i) => cells.reduce((s, c) => s + c[i], 0) / cells.length - (game.dims[i] - 1) / 2);
    const dir = Math.abs(out[0]) >= Math.abs(out[1]) ? [Math.sign(out[0]) || 1, 0, 0] : [0, 0, Math.sign(out[1])];
    const steps = rng() < 0.5 ? 1 : 2, pos = p.pos.map((v, i) => v + dir[i] * steps);
    if (p.worldCells(pos).every((c) => game.boxDistance(c) <= VISITOR.reach && !occ.has(key(c))))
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
