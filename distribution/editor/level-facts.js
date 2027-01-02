// What a list of levels says of each one beside its name: how hard it is with no piece laid, and its tags. The difficulty is
// judged by the published game (js/difficulty.js), once for each level, and only when it comes into view: it takes a moment.
import { LEVELS, levelOf, zonesOf } from "../../web/js/difficulty.js";
import { decodeFigure, shapeCode } from "../../web/js/figures.js";

const known = new Map(); // code of the shape -> points, 0 to 100
const chip = (className, textContent = "", title = "") => Object.assign(document.createElement("b"), { className, textContent, title });

function fill(badge) {
  const { code } = badge.dataset;
  if (!known.has(code)) { const cells = decodeFigure(code); known.set(code, cells ? zonesOf(cells).points : null); }
  const points = known.get(code);
  if (points === null) { badge.remove(); return; }
  const level = levelOf(points);
  badge.dataset.level = level;
  badge.textContent = `${LEVELS[level]} ${points}`;
  badge.title = `Difficoltà di base, senza pezzi già messi: ${points} su 100`;
}
// one at a time, so that the page keeps answering
const queue = [];
let timer = 0;
function next() {
  timer = 0;
  const badge = queue.shift();
  if (!badge) return;
  if (badge.isConnected) fill(badge);
  timer = setTimeout(next);
}
const near = new IntersectionObserver((list) => {
  for (const { target, isIntersecting } of list) if (isIntersecting) { near.unobserve(target); queue.push(target); }
  timer ||= setTimeout(next);
}, { rootMargin: "100px" });

/** The difficulty and the tags of a level, in a line to put beside its name. */
export function levelFacts(code, tags = []) {
  const badge = chip("badge hard", "…"), line = Object.assign(document.createElement("span"), { className: "facts" });
  badge.dataset.code = shapeCode(code);
  line.append(badge, ...tags.map((tag) => chip("badge tag", tag, "Tag")));
  if (known.has(badge.dataset.code)) fill(badge); else near.observe(badge);
  return line;
}
