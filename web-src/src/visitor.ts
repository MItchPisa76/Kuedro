// A visitor: an animal that comes when the player makes no move for a while and throws the pieces about. Here is what
// all of them share: how they move, what they can do, what happens to the pieces. Which ones there are, with their bodies
// and their modes: visitors/ (one plugin each). No page here (tests/visitor.test.mjs): app/visitor.ts puts them in the scene.
import type { Object3D } from "../vendor/three.module.min.js";
import { key, type Cell, type Game, type Piece, type Placement } from "./game.js";
import { msg } from "./i18n.js";
import type { ReactionKind } from "./reactions.js";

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

/** A place in the world: y is over the floor. */
export type Spot = [x: number, y: number, z: number];
/** A visitor at a moment. yaw: where it looks (turning about y from +x); the rest, 0..1 but for `step` (cycles of the legs) and `pitch` (radians). */
export interface VisitorPose { at: Spot; yaw: number; step: number; pitch: number; paw: number; crouch: number; turn: number; groom: number; rest: number; sniff: number; scratch: number; hiss: number }
/** A piece of a visit: the pose at u (0..1) of its seconds, and what happens at a moment of it. */
export interface Act { seconds: number; pose: (u: number) => Partial<VisitorPose>; event?: { at: number; run: () => void }; /** in the air: it ends before anything else */ air?: boolean }

/** A piece to hit, and from where: the place to stand in, the piece under it (null: the floor), the cube the paw goes to. */
export interface Reach { piece: Piece; at: Spot; on: Piece | null; aim: Spot }

/** What a visitor needs of the game (app/visitor.ts). */
export interface VisitorWorld {
  /** how long it is */
  size: number;
  /** from the middle of the figure: where it is out of the screen, and where it can walk all round it */
  far: number; near: number;
  /** how tall the figure is */
  height: number;
  /** the way it crosses the screen, on the floor (length 1) */
  way: [x: number, z: number];
  /** a placed piece to hit, and from where; null when none is left */
  target(): Reach | null;
  /** a piece round the figure to play with, and from where; not `but`, if there are others */
  toy(but: Piece | null): Reach | null;
  /** no piece is left in the figure: there is room to walk in it */
  clear(): boolean;
  /** throws up to n placed pieces about: this one, then the nearest; the one it stands on last */
  hit(n: number, piece: Piece, stand: Piece | null): void;
  /** its paws scrape a piece: it trembles */
  scratch(piece: Piece): void;
  /** a loose piece hit in play: pushed away if the player leaves it alone, else it only moves on the screen */
  tease(piece: Piece): void;
  /** whether it stays near the figure after its trick, instead of going */
  stays(): boolean;
  /** a place to stay, near the figure and in sight */
  nook(): Spot;
  /** where the player's pointer is (the last touch, with the fingers), on the floor; and a place near it to hiss at it from */
  pointer(): Spot;
  facing(): Spot;
  /** it starts to hiss */
  hiss(): void;
  /** the player has been doing nothing for a while */
  quiet(): boolean;
  /** the player has played on and then waited again: time for another trick */
  again(): boolean;
}

/** A mode of a visitor: its trick, one act after the other. Then it stays near the figure, or goes (Visitor.life). */
export interface VisitorMode {
  /** in the setting of the mode (`catMode` for the cat) and in the address */
  id: string;
  /** the button in ⚙, and its explanation */
  label: string;
  title: string;
  visit(v: Visitor): Generator<Act>;
}

/** Its body in 3D: it looks toward +x, on y = 0, about 1 tall. */
export interface VisitorBody { group: Object3D; /** time (seconds) moves what is never still */ pose(p: VisitorPose, time: number): void }

/** An animal, with all that is its own. */
export interface VisitorPlugin {
  id: string;
  /** its section in ⚙: name, sign, and what it does */
  name: string; icon: string; about: string;
  /** its settings, by name (app/settings.ts): whether it comes, after how many seconds, its mode, whether it
   *  stays near the figure afterwards, whether the damage stays when it is sent away */
  settings: { on: string; after: string; mode: string; stays: string; permanent: string };
  modes: readonly VisitorMode[];
  body(): VisitorBody;
  /** how a piece moves when scratched, hit, and played with (reactions.ts) */
  reactions: { scratch: ReactionKind; hit: ReactionKind; play: ReactionKind };
  /** what is told at its first blow (hitForGood: when the damage stays), and when it is sent away and the figure put back */
  says: { hit: string; hitForGood: string; putBack: string; /** back to hiss */ hiss: string };
}
/** The mode that takes one of the others at random at each visit. */
export const ANY_MODE = { id: "caso", label: msg("A caso"), title: msg("Ogni volta una modalità diversa") };
/** What the setting of the mode can be, for ⚙. */
export const modeChoices = (p: VisitorPlugin) => [ANY_MODE, ...p.modes];
export const modeOf = (p: VisitorPlugin, id: string, rng: () => number = Math.random): VisitorMode =>
  p.modes.find((m) => m.id === id) ?? p.modes[Math.floor(rng() * p.modes.length)];

const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** A bump: 0 at a and b, 1 halfway. */
const bump = (t: number, a: number, b: number) => (t > a && t < b ? Math.sin((Math.PI * (t - a)) / (b - a)) : 0);
/** From 0 up to 1 and back, staying there. */
const hold = (u: number, edge: number) => Math.min(1, u / edge, (1 - u) / edge);
/** The angle from a to b the short way. */
const shortest = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Looking from a place to another. */
const toward = (a: Spot, b: Spot) => Math.atan2(-(b[2] - a[2]), b[0] - a[0]);

/** An animal on its visit. The modes use swipe, groom, rest, pause, play, down; `step` moves it. */
export class Visitor {
  pose: VisitorPose;
  /** the piece it is standing on */
  stand: Piece | null = null;
  fled = false;
  /** a click it answers to at once (react), and what it was doing, to go back to it */
  private call: (() => Generator<Act>) | null = null;
  private answer: Generator<Act> | null = null;
  private paused: { act: Act | null; t: number; at: Spot; yaw: number; on: Piece | null } | null = null;
  private offended = false; // sent away, it is to come back once
  private acts: Generator<Act>;
  private act: Act | null = null;
  private t = 0;

  constructor(readonly world: VisitorWorld, pick: () => VisitorMode, private rng: () => number = Math.random) {
    this.pose = { at: this.door(-1), yaw: 0, step: 0, pitch: 0, paw: 0, crouch: 0, turn: 0, groom: 0, rest: 0, sniff: 0, scratch: 0, hiss: 0 };
    this.pose.yaw = toward(this.pose.at, [0, 0, 0]);
    this.acts = this.life(pick);
  }
  /** Its trick, then near the figure until it is time for another one; it goes when it is not to stay. */
  private *life(pick: () => VisitorMode): Generator<Act> {
    do yield* pick().visit(this); while (yield* this.stay());
    yield* this.leave();
  }

  /** dt seconds later; false when it has gone. held: the blow waits (the player is moving a piece). */
  step(dt: number, held = false): boolean {
    if (this.call && !this.act?.air) {
      this.paused ??= { act: this.act, t: this.t, at: this.pose.at, yaw: this.pose.yaw, on: this.stand };
      this.answer = this.call();
      this.call = this.act = null;
    }
    while (!this.act) {
      const next = (this.answer ?? this.acts).next();
      if (!next.done) { this.act = next.value; this.t = 0; }
      else if (!this.answer) return false;
      else { // back to what it was doing
        ({ act: this.act, t: this.t } = this.paused!);
        this.answer = this.paused = null;
      }
    }
    const act = this.act, was = this.t, event = act.event;
    this.t = Math.min(act.seconds, was + dt);
    if (event && was < event.at && this.t >= event.at) {
      if (held) this.t = was;
      else event.run();
    }
    const { yaw, ...rest } = { step: 0, pitch: 0, paw: 0, crouch: 0, turn: 0, groom: 0, rest: 0, sniff: 0, scratch: 0, hiss: 0, yaw: this.pose.yaw, ...act.pose(this.t / act.seconds) };
    this.pose = { at: this.pose.at, ...rest, yaw: this.pose.yaw + shortest(this.pose.yaw, yaw) * (1 - Math.exp(-dt * 12)) };
    if (this.t >= act.seconds) this.act = null;
    return true;
  }
  /** Sent away: down and off, by the nearer side. offended: then it comes back once, hisses at the pointer and runs away again. */
  flee(offended = false) {
    if (this.fled && (offended || !this.offended)) return;
    this.fled = true;
    this.offended = offended;
    this.stand = null;
    this.act = this.call = this.answer = this.paused = null;
    this.acts = this.flight();
  }
  /** A click far from it: it crouches and leaps there (the place to land on, and the point to fall upon). Then it goes back to what it was doing. */
  pounce(to: Spot, point: Spot) { this.react(() => this.ambush(to, point)); }
  /** A click near it: it hisses at that point. */
  spit(point: Spot) { this.react(() => this.hissing(() => point)); }
  private react(what: () => Generator<Act>) {
    if (this.fled) return;
    this.call = function* (this: Visitor): Generator<Act> { 
      yield* what();
      const back = this.paused!;
      yield* this.go(back);
      yield { seconds: 0.35, pose: () => ({ yaw: back.yaw }) }; // looking where it was looking
    }.bind(this);
  }
  private *ambush(to: Spot, point: Spot): Generator<Act> {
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
  private *hissing(point: () => Spot): Generator<Act> {
    yield { seconds: VISITOR.hiss, event: { at: 0.2, run: () => this.world.hiss() }, pose: (u) => ({ yaw: toward(this.pose.at, point()), hiss: hold(u, 0.12) }) };
  }
  private *flight(): Generator<Act> {
    yield this.run(this.door(this.side()), VISITOR.flee);
    if (!this.offended) return;
    yield { seconds: VISITOR.out, pose: () => ({}) };
    yield this.run(this.world.facing());
    yield* this.hissing(() => this.world.pointer());
    yield this.run(this.door(this.side()), VISITOR.flee);
  }

  // ---- what a mode can make it do
  /** Goes to a placed piece, sniffs it, scratches it, then hits it with the paw: it flies, and with it the nearest ones, up to n. False when there is none. */
  *swipe(n: number): Generator<Act, boolean> {
    const to = this.world.target();
    if (!to) return false;
    yield* this.go(to);
    yield* this.work(to, () => this.world.hit(n, to.piece, this.stand));
    return true;
  }
  /** Sits and washes its face. */
  *groom(seconds: number): Generator<Act> { yield { seconds, pose: (u) => ({ groom: hold(u, 0.15), turn: hold(u, 0.15) }) }; }
  /** Lies down for a nap. */
  *rest(seconds: number): Generator<Act> { yield { seconds, pose: (u) => ({ rest: hold(u, 0.15), turn: hold(u, 0.15) * 0.5 }) }; }
  /** Between a piece and the next: a wash or a nap. */
  *pause(): Generator<Act> { yield* this.rng() < 0.5 ? this.groom(4) : this.rest(5); }
  /** Plays with the pieces round the figure, one after the other with a pause between, until all are back in it (or in the tray). */
  *play(): Generator<Act> { while (yield* this.tease()) if (this.world.toy(null)) yield* this.pause(); }
  private toy: Piece | null = null;
  /** Goes to a loose piece, not the one of before if there are others, and hits it. False when there is none. */
  private *tease(): Generator<Act, boolean> {
    const to = this.world.toy(this.toy);
    if (!to) return false;
    this.toy = to.piece;
    yield* this.go(to);
    yield* this.work(to, () => this.world.tease(to.piece));
    return true;
  }
  /** What it does to a piece once beside it: sniffs it, scratches it, then the blow. */
  private *work({ piece, aim }: Reach, run: () => void): Generator<Act> {
    const yaw = toward(this.pose.at, aim);
    yield { seconds: VISITOR.sniff, pose: (u) => ({ yaw, sniff: hold(u, 0.2) }) };
    yield { seconds: VISITOR.scratch, event: { at: 0.15, run: () => this.world.scratch(piece) }, pose: (u) => ({ yaw, scratch: hold(u, 0.15) }) };
    yield this.blow(run, aim);
  }
  /** To the place to hit a piece from, wherever it is: on the floor round the figure, up and down with a jump. */
  private *go({ at, on }: Pick<Reach, "at" | "on">): Generator<Act> {
    const { near, size } = this.world, here = () => Math.hypot(at[0] - this.pose.at[0], at[2] - this.pose.at[2]);
    if (at[1] > 0.01) {
      if (this.pose.at[1] < 0.01 && here() > size) yield this.run(this.round(at, near)); // under it, then up
    } else yield* this.down(at);
    this.stand = on;
    if (Math.abs(at[1] - this.pose.at[1]) > 0.01) yield this.jump(at);
    else if (here() > 0.01) yield at[1] > 0.01 ? this.jump(at) : this.run(at);
  }
  /**
   * Near the figure, washing or resting; when the player leaves it alone it plays with a loose piece, then rests again. True when it is time
   * for another trick, false when it is to go.
   */
  private *stay(): Generator<Act, boolean> {
    for (;;) {
      if (!this.world.stays()) return false;
      if (this.world.again()) return true;
      yield* this.down();
      const nook = this.world.nook();
      if (Math.hypot(nook[0] - this.pose.at[0], nook[2] - this.pose.at[2]) > this.world.size * 0.7) yield this.run(nook);
      yield { seconds: 1.5, pose: (u) => ({ turn: hold(u, 0.3) }) }; // looks at the player
      yield* this.pause();
      if (this.world.quiet()) yield* this.tease();
    }
  }
  /** Off the figure, to the floor on the side of `to` (right below, if the figure is empty). */
  *down(to: Spot = this.pose.at): Generator<Act> {
    this.stand = null;
    if (this.pose.at[1] > 0.01) yield this.jump(this.world.clear() ? [this.pose.at[0], 0, this.pose.at[2]] : this.round(to, this.world.near));
  }
  /** Down, and out of the screen. */
  *leave(): Generator<Act> {
    yield* this.down();
    yield this.run(this.door(this.side()));
  }

  // ---- the places and the acts they are made of
  /** Which side of the screen is nearer: 1 the one it goes toward, -1 the one it came from. */
  private side() { const { way } = this.world, [x, , z] = this.pose.at; return x * way[0] + z * way[1] >= 0 ? 1 : -1; }
  private door(side: number): Spot { const { way, far } = this.world; return [way[0] * far * side, 0, way[1] * far * side]; }
  /** On the floor, that far from the middle of the figure, on the side of a place. */
  private round([x, , z]: Spot, far: number): Spot { const r = Math.hypot(x, z), { way } = this.world; return r > 0.01 ? [x / r * far, 0, z / r * far] : [way[0] * far, 0, way[1] * far]; }

  /** Over the floor, going round the figure (down to the floor first, if it was up). */
  private run(to: Spot, speed = VISITOR.speed): Act {
    const from = this.pose.at, { size, near } = this.world;
    const r0 = Math.hypot(from[0], from[2]), r1 = Math.hypot(to[0], to[2]), a1 = Math.atan2(to[2], to[0]);
    const a0 = r0 < size / 2 ? a1 : Math.atan2(from[2], from[0]), turn = shortest(a0, a1);
    // on the way round it keeps off the corners of the figure
    const wide = Math.max(0, near - Math.min(r0, r1)) * Math.min(1, Math.abs(turn));
    // from the middle of the figure there is no angle to follow, and an empty one is not in the way: straight
    const straight = r0 < size / 2 || this.world.clear();
    const place = (u: number): Spot => {
      const y = from[1] * Math.max(0, 1 - (3 * u) ** 2);
      if (straight) return [mix(from[0], to[0], u), y, mix(from[2], to[2], u)];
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
  private jump(to: Spot, seconds = VISITOR.jump, clears = 0): Act {
    const from = this.pose.at, over = Math.max(this.world.size * 0.6, clears);
    return {
      seconds, air: true,
      pose: (u) => {
        this.pose.at = [mix(from[0], to[0], u), mix(from[1], to[1], u) + 4 * over * u * (1 - u), mix(from[2], to[2], u)];
        return { pitch: 0.6 * (1 - 2 * u), yaw: toward(from, to) };
      },
    };
  }
  private blow(run: () => void, aim: Spot): Act {
    const yaw = toward(this.pose.at, aim);
    return {
      seconds: VISITOR.blow, event: { at: VISITOR.lands, run },
      pose: (u) => { const t = u * VISITOR.blow; return { yaw, crouch: bump(t, 0, 0.3), paw: bump(t, 0.25, VISITOR.lands + 0.2) }; },
    };
  }
}

// ---- what it does to the pieces
/** The pieces it can throw about: well placed in the figure, not fixed and not in the player's hand. */
export const preyOf = (game: Game, spared: (p: Piece) => boolean) => game.pieces.filter((p) => p.onBoard && p.state === "ok" && !spared(p));

/** Where a piece was before it was hit. */
export interface Damage extends Placement { piece: Piece; formIndex: number; /** it was put back in the tray, not by the player */ inTray?: boolean }
const damageOf = (piece: Piece): Damage => ({ piece, pos: piece.pos.slice(), rot: piece.rot, formIndex: piece.formIndex });

/**
 * Throws the first `most` of these pieces round the figure, turned as it comes; one that has no room, or is taken away (take: how often), goes back to the
 * tray. score: which places are better (as in game.parkSpot). One change of the game.
 */
export function scatter(game: Game, prey: Piece[], most: number, score: (cells: Cell[]) => number, rng: () => number = Math.random, take = 0): Damage[] {
  const hit = prey.slice(0, most).map(damageOf);
  for (const d of hit) {
    const p = d.piece;
    const spot = rng() > 1 - take ? null : game.parkSpot(p, game.occupancy(p), (cells) => score(cells) + rng() * 250);
    if (spot) { p.pos = spot.pos; p.rot = spot.rot; }
    else { p.onBoard = false; d.inTray = true; }
  }
  if (hit.length) game.emit();
  return hit;
}
/** Pushes a loose piece a cell or two away from the figure; too far, with no room there, or taken away (VISITOR.take), it goes back to the tray. One change of the game. */
export function push(game: Game, p: Piece, rng: () => number = Math.random): Damage {
  const d = damageOf(p), cells = p.worldCells(), occ = game.occupancy(p);
  // away from the figure, along the side it is on
  const out = [0, 2].map((i) => cells.reduce((s, c) => s + c[i], 0) / cells.length - (game.dims[i] - 1) / 2);
  const dir = Math.abs(out[0]) >= Math.abs(out[1]) ? [Math.sign(out[0]) || 1, 0, 0] : [0, 0, Math.sign(out[1])];
  const taken = rng() > 1 - VISITOR.take, steps = rng() < 0.5 ? 1 : 2, pos = p.pos.map((v, i) => v + dir[i] * steps);
  if (!taken && p.worldCells(pos).every((c) => game.boxDistance(c) <= VISITOR.reach && !occ.has(key(c)))) p.pos = pos;
  else { p.onBoard = false; d.inTray = true; }
  game.emit();
  return d;
}
/**
 * Puts back the pieces still out of the figure where their place is free, whatever the player did meanwhile
 * (a piece the player has put in the figure or in the tray stays there). Gives how many went back.
 */
export function repair(game: Game, damage: Damage[], spared: (p: Piece) => boolean): number {
  let n = 0;
  for (const { piece: p, pos, rot, formIndex, inTray } of damage) {
    if ((p.onBoard ? p.state === "ok" : !inTray) || p.formIndex !== formIndex || spared(p)) continue;
    const occ = game.occupancy(p);
    if (p.worldCells(pos, rot).some((c) => occ.has(key(c)))) continue;
    p.pos = pos.slice(); p.rot = rot; p.onBoard = true;
    n++;
  }
  if (n) game.emit();
  return n;
}
