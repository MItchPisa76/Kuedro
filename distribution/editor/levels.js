// Every level the game can propose, for the bundles: the figures that come with the game (data/goals.json) and those made in
// /build (table goalsNT), with their tags. All read through the modules of the published game: no rule of the game is written here.
const GAME = "../../web/";
const part = (name) => import(`${GAME}js/${name}.js`);

/** { code, title, tags, free }: free, it is in the game for everyone, also when a locked bundle has it. Created: null when the server did not answer. */
async function read() {
  const [{ readGoals }, { GOAL_NAMES }, { codeOf }, { createdGoals }, { keptTags, loadTags, tagsOf }] = await Promise.all(["game", "goal-names", "figures", "goal-sources", "tags"].map(part));
  const [file, created, tags] = await Promise.all([fetch(new URL(`${GAME}data/goals.json`, import.meta.url)).then((r) => r.json()), createdGoals(), loadTags()]);
  const book = tags ?? keptTags(), seen = new Set();
  const level = (goal, free) => ({ code: codeOf(goal), title: goal.title ?? GOAL_NAMES[goal.name] ?? goal.name, tags: tagsOf(book, goal), free });
  const levels = [...readGoals(file).map((g) => level(g, true)), ...(created ?? []).map((g) => level(g, false))].filter((l) => !seen.has(l.code) && seen.add(l.code));
  return { levels, tags: book.tags.filter((t) => levels.some((l) => l.tags.includes(t))), missing: !created, oldTags: !tags };
}
let asked = null;
/** Asked once; again after a failure, or when the server did not answer. */
export function allLevels() {
  asked ??= read().then((r) => { if (r.missing || r.oldTags) asked = null; return r; }, (e) => { asked = null; throw e; });
  return asked;
}

const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** The levels with these words, all of them, in the name or in the tags, and with this tag ("" for any). */
export function findLevels(levels, words, tag) {
  const each = plain(words).split(/\s+/).filter(Boolean);
  return levels.filter((l) => (!tag || l.tags.includes(tag)) && each.every((w) => plain([l.title, ...l.tags].join(" ")).includes(w)));
}
