// How a piece answers when it has been checked after being put down: a solution is still there (two
// little hops, wagging, a green ✓) or none is left (it shakes its head, a red ✗). And how it flies when the cat (visitors/cat/) hits it or plays with it. Only numbers here, no
// three.js: the movement at a moment. app/piece-view.ts plays it (PieceView.react) and shows the mark.
// To change an animation, change its entry in REACTIONS.

export type ReactionKind = "good" | "bad" | "cat" | "scratch" | "play";

/** A moment of a reaction: lift (up) and side (to the right of the screen) in cells, tilt in radians, scale, glow 0..1. */
export interface ReactionPose { lift: number; side: number; tilt: number; scale: number; glow: number }

interface Reaction {
  seconds: number;
  /** the light the piece takes, and the sign shown over it */
  color: number;
  mark: string;
  /** the movement at u (0..1); at 0 and 1 the piece must be exactly in its place */
  move: (u: number) => Omit<ReactionPose, "glow">;
}

/** A hop from u = a to b, as high as h. */
const hop = (u: number, a: number, b: number, h: number) => (u > a && u < b ? h * Math.sin((Math.PI * (u - a)) / (b - a)) : 0);
/** A swing to both sides, n times, dying out. */
const wag = (u: number, n: number) => Math.sin(u * Math.PI * 2 * n) * (1 - u);

export const REACTIONS: Record<ReactionKind, Reaction> = {
  good: {
    seconds: 0.95, color: 0x3ddc55, mark: "✓",
    move: (u) => ({ lift: hop(u, 0, 0.55, 0.55) + hop(u, 0.55, 0.9, 0.2), side: 0, tilt: 0.2 * wag(u, 2), scale: 1 + 0.08 * Math.sin(Math.PI * u) }),
  },
  bad: {
    seconds: 0.7, color: 0xff2a1a, mark: "✗",
    move: (u) => ({ lift: 0, side: 0.24 * wag(u, 4), tilt: 0, scale: 1 }),
  },
  cat: {
    seconds: 1.1, color: 0xffb347, mark: "🐾",
    move: (u) => ({ lift: hop(u, 0, 0.7, 0.95) + hop(u, 0.7, 1, 0.2), side: 0, tilt: 0.7 * wag(u, 2), scale: 1 }),
  },
  scratch: { // while the cat's paws scrape it: it trembles in its place
    seconds: 1.2, color: 0xffb347, mark: "🐾",
    move: (u) => ({ lift: 0, side: 0.05 * Math.sin(u * Math.PI * 14) * Math.sin(Math.PI * u), tilt: 0.03 * Math.sin(u * Math.PI * 10) * Math.sin(Math.PI * u), scale: 1 }),
  },
  play: {
    seconds: 0.9, color: 0xffb347, mark: "🧶",
    move: (u) => ({ lift: hop(u, 0, 0.6, 0.6) + hop(u, 0.6, 1, 0.2), side: 0.3 * wag(u, 1), tilt: 0.45 * wag(u, 2), scale: 1 }),
  },
};

const REST = { lift: 0, side: 0, tilt: 0, scale: 1 };
/** The reaction `t` seconds after its start; null when it is over. still: only the light («reduce motion»). */
export function reactionPose(kind: ReactionKind, t: number, still = false): ReactionPose | null {
  const r = REACTIONS[kind], u = t / r.seconds;
  if (u >= 1) return null;
  return { ...(still ? REST : r.move(u)), glow: Math.sin(Math.PI * u) };
}
