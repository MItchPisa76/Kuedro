// The rules of ads, codes and bundles, with no page: tests/offers.test.mjs.
import type { Bundle, Code, Gift, Offers, OwnAd, Words2 } from "./contract.js";
import { toGoal } from "../figures.js";
import type { Goal } from "../game.js";

export const wordsIn = (words: Words2, language: string): string => (language === "it" ? words.it : words.en);

/** yyyy-mm-dd where the player is. */
export const dayOf = (now: Date): string => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const runs = ({ from, to }: { from?: string; to?: string }, day: string) => (!from || from <= day) && (!to || day <= to);

// ---------------------------------------------------------------- ads

export interface Pace { finished: number; last: number }
/** Whether an ad may show now: enough figures finished and enough time since the last one. */
export const adIsDue = ({ finished, last }: Pace, { every, minutes }: { every: number; minutes: number }, now: number): boolean =>
  finished >= every && now - last >= minutes * 60_000;

/** One of our ads for this place, by weight; random: 0 to 1. */
export function pickAd(ads: OwnAd[], place: OwnAd["places"][number], day: string, random: number): OwnAd | null {
  const fit = ads.filter((a) => a.places.includes(place) && runs(a, day));
  let at = random * fit.reduce((sum, a) => sum + (a.weight ?? 1), 0);
  return fit.find((a) => (at -= a.weight ?? 1) < 0) ?? null;
}

// ---------------------------------------------------------------- codes

/** As it is compared: no matter the case, the spaces and the dashes. */
export const cleanCode = (code: string): string => code.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
/** distribution/rules.mjs makes the same one: the two go together. */
export async function codeHash(gameId: string, code: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${gameId}:${cleanCode(code)}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export type Found = { is: "good"; code: Code } | { is: "unknown" | "early" | "late" };
export async function findCode({ gameId, codes }: Offers, typed: string, day: string): Promise<Found> {
  const hash = await codeHash(gameId, typed), code = codes.find((c) => c.hash === hash);
  if (!code) return { is: "unknown" };
  if (code.from && day < code.from) return { is: "early" };
  return code.to && day > code.to ? { is: "late" } : { is: "good", code };
}
/** All that the codes used in this browser give, also after their last day; one taken off the file gives nothing more. */
export function giftsOf({ codes }: Offers, used: string[]): { noAds: boolean; bundles: Set<string> } {
  const gifts: Gift[] = codes.filter((c) => used.includes(c.hash)).map((c) => c.gives);
  return { noAds: gifts.some((g) => g.noAds), bundles: new Set(gifts.flatMap((g) => g.bundles ?? [])) };
}

// ---------------------------------------------------------------- bundles

/** The figures of the bundles for the menu, each one once. */
export function bundleGoals(bundles: Bundle[]): Goal[] {
  const goals = new Map<string, Goal>();
  for (const { id, figures } of bundles)
    for (const { code, title } of figures) {
      const goal = toGoal({ code, title, solution: null });
      if (goal && !goals.has(goal.name)) goals.set(goal.name, { ...goal, bundle: id });
    }
  return [...goals.values()];
}
