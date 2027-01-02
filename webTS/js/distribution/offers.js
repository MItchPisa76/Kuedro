import { codeOf, toGoal } from "../figures.js?v=8d0ab6bdea";
export const wordsIn = (words, language) => (language === "it" ? words.it : words.en);
/** yyyy-mm-dd where the player is. */
export const dayOf = (now) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const runs = ({ from, to }, day) => (!from || from <= day) && (!to || day <= to);
/** Whether an ad may show now: enough figures finished and enough time since the last one. */
export const adIsDue = ({ finished, last }, { every, minutes }, now) => finished >= every && now - last >= minutes * 60_000;
/** One of our ads for this place, by weight; random: 0 to 1. */
export function pickAd(ads, place, day, random) {
    const fit = ads.filter((a) => a.places.includes(place) && runs(a, day));
    let at = random * fit.reduce((sum, a) => sum + (a.weight ?? 1), 0);
    return fit.find((a) => (at -= a.weight ?? 1) < 0) ?? null;
}
// ---------------------------------------------------------------- codes
/** As it is compared: no matter the case, the spaces and the dashes. */
export const cleanCode = (code) => code.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
/** distribution/rules.mjs makes the same one: the two go together. */
export async function codeHash(gameId, code) {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${gameId}:${cleanCode(code)}`));
    return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function findCode({ gameId, codes }, typed, day) {
    const hash = await codeHash(gameId, typed), code = codes.find((c) => c.hash === hash);
    if (!code)
        return { is: "unknown" };
    if (code.from && day < code.from)
        return { is: "early" };
    return code.to && day > code.to ? { is: "late" } : { is: "good", code };
}
/** All that the codes used in this browser give, also after their last day; one taken off the file gives nothing more. */
export function giftsOf({ codes }, used) {
    const gifts = codes.filter((c) => used.includes(c.hash)).map((c) => c.gives);
    return { noAds: gifts.some((g) => g.noAds), bundles: new Set(gifts.flatMap((g) => g.bundles ?? [])) };
}
// ---------------------------------------------------------------- bundles
/** The figures of the bundles for the menu, each one once. */
export function bundleGoals(bundles) {
    const goals = new Map();
    for (const { id, figures } of bundles)
        for (const { code, title } of figures) {
            const goal = toGoal({ code, title, solution: null });
            if (goal && !goals.has(goal.name))
                goals.set(goal.name, { ...goal, bundle: id });
        }
    return [...goals.values()];
}
/** Whether the base game has this figure: with no base chosen, any. */
export const inBase = ({ base }, goal) => !base || base.figures.some((f) => f.code === codeOf(goal));
/** A figure of a locked bundle none of the codes used gives. */
export const isLocked = ({ bundles }, open, { bundle }) => !!bundle && !open.has(bundle) && bundles.find((b) => b.id === bundle)?.access === "locked";
/**
 * The levels of this copy. own: the figures that come with the game. Those out of the base stay only if a bundle has them, and are
 * then the bundle's; added: the figures of the base and of the bundles that the game does not have.
 */
export function levelsOf(own, { base, bundles }) {
    const inBundle = bundleGoals(bundles), byCode = new Map(inBundle.map((g) => [codeOf(g), g.bundle]));
    const kept = own.flatMap((g) => {
        if (inBase({ base }, g))
            return [g];
        const bundle = byCode.get(codeOf(g));
        return bundle ? [{ ...g, bundle }] : [];
    });
    const extra = (base?.figures ?? []).flatMap(({ code, title }) => toGoal({ code, title, solution: null }) ?? []);
    const seen = new Set();
    return { own: kept, added: [...extra, ...inBundle].filter((g) => !seen.has(g.name) && !!seen.add(g.name)) };
}
