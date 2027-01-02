import { $ } from "../dom.js?v=0cd535ab44";
import { t } from "./language.js?v=0cd535ab44";
import { HINT, settings } from "./settings.js?v=0cd535ab44";
import { boardKey } from "./current-game.js?v=0cd535ab44";
import { later } from "./links.js?v=0cd535ab44";
// What counts is what was told: a piece's place, with the other pieces where they were (at the level «Pezzo», the
// piece alone). Told again it costs nothing, and neither does an answer with no place to go to. Undoing a move gives
// nothing back; a new game does (forgetMoves), and the session keeps them over a reload.
const told = new Set();
let extra = 0; // the ones given on top of the limit (ads.ts)
const keyStart = (p) => `${boardKey(p)}/${p.name}/`;
const keyOf = (p, c) => keyStart(p) + (settings.hints === HINT.piece ? `?${c.formIndex ?? ""}` : c.k);
/** The hints left in this game (Infinity with no limit). */
export const hintsLeft = () => (settings.hintMax ? Math.max(0, settings.hintMax + extra - told.size) : Infinity);
export const wasTold = (p, c) => told.has(keyOf(p, c));
/** Whether something was told of this piece, on this board. */
export const anyTold = (p) => { const s = keyStart(p); return [...told].some((k) => k.startsWith(s)); };
/** This place is being told: one hint less, unless it was told before. */
export function tell(p, c) {
    told.add(keyOf(p, c));
    hintLeftUi();
    later.saveSession();
}
export const toldList = () => [...told];
export const extraHints = () => extra;
/** One more hint for this game. */
export function giveHint() { extra++; hintLeftUi(); later.saveSession(); }
/** The hints of this game: none for a new one, or those the session kept. */
export function setTold(list = [], given = 0) {
    const change = told.size > 0 || list.length > 0 || extra !== given;
    extra = given;
    told.clear();
    for (const k of list)
        told.add(k);
    hintLeftUi();
    if (change)
        later.saveSession();
}
export function hintLeftUi() {
    const n = hintsLeft(), el = $("hintLeft"), text = t("Aiuti rimasti: {n}", { n });
    el.classList.toggle("hidden", n === Infinity);
    el.textContent = n === Infinity ? "" : String(n);
    el.title = text;
    el.setAttribute("aria-label", text);
    $("hint").classList.toggle("btn--spent", n === 0);
}
