// How hard each figure is, on its card in the menu: four bars and a word (src/difficulty.ts has the rules).
import { LEVELS, difficultyOf, type Difficulty } from "../difficulty.js";
import { find } from "../dom.js";
import { shapeCodeOf } from "../figures.js";
import type { Goal } from "../game.js";
import { t } from "./language.js";
import { settings } from "./settings.js";

const known = new Map<string, Difficulty>(); // by shape: the same one in two tables is judged once
interface Card { el: HTMLElement; goal: Goal }
let waiting: Card[] = [], timer = 0;

function draw({ el, goal }: Card) {
  const badge = find(el, ".card__difficulty"), d = settings.difficulty ? known.get(shapeCodeOf(goal)) : undefined;
  badge.classList.toggle("hidden", !d);
  if (!d) return;
  badge.dataset.level = String(d.level);
  find(badge, "b").textContent = t(LEVELS[d.level]);
  badge.title = t("Difficoltà: {points} su 100", { points: d.points });
}
/** One figure at a time, so the menu keeps answering meanwhile. */
function next() {
  timer = 0;
  const card = waiting.shift();
  if (!card) return;
  const code = shapeCodeOf(card.goal);
  if (!known.has(code)) known.set(code, difficultyOf(card.goal.cells));
  draw(card);
  if (waiting.length) timer = window.setTimeout(next);
}
/** The badge of every card; the figures not judged yet follow by themselves. */
export function showDifficulty(cards: Card[]): void {
  cards.forEach(draw);
  waiting = settings.difficulty ? cards.filter(({ goal }) => !known.has(shapeCodeOf(goal))) : [];
  if (waiting.length && !timer) timer = window.setTimeout(next);
}
