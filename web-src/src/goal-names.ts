import { msg } from "./i18n.js";

/** Names shown for the figures of data/goals.json (in Italian: the game calls `t` on them). */
export const GOAL_NAMES: Record<string, string> = {
  Square8x8: msg("Quadrato 8×8"), Triangle: msg("Triangolo"), Cube4x4x4: msg("Cubo 4×4×4"),
  Pyramid2: msg("Piramide"), Prism3D6x6x2: msg("Prisma 6×6×2"), ThreeCubes: msg("Tre cubi"),
  RockHorns: msg("Rock n' Roll"),
};
