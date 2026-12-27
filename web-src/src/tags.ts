// The tags of the figures: which exist and which each figure has, on the game's server (SQLServer figure-tags.js,
// /figures/tags), made and given in build.html, used by the figure menu of the game. No page here (tests/tags.test.mjs).
// A figure the server knows no tags of has its first one: ORIGIN for those of the Unity database, CUSTOM for all the others.
import { jsonHeaders } from "./auth.js";
import { DB_URL } from "./db.js";
import { codeOf } from "./figures.js";
import { inDatabase, type Goal } from "./game.js";

export const ORIGIN = "Origin";
export const CUSTOM = "Custom";
/** These two always exist. */
export const isBaseTag = (tag: string): boolean => tag === ORIGIN || tag === CUSTOM;
export const TAG_MAX = 20;

/** Every tag there is, and those of the figures (by code) that were given some. */
export interface TagBook { tags: string[]; figures: Record<string, string[]> }
export const NO_TAGS: TagBook = { tags: [ORIGIN, CUSTOM], figures: {} };

export const firstTag = (goal: Goal | null): string => (inDatabase(goal) ? ORIGIN : CUSTOM);
/** The tags of the figure with this code; goal: the game's figure, if it is one. */
export const tagsOfCode = (book: TagBook, code: string, goal: Goal | null): string[] =>
  book.figures[code]?.length ? book.figures[code] : [firstTag(goal)];
export const tagsOf = (book: TagBook, goal: Goal): string[] => tagsOfCode(book, codeOf(goal), goal);

// ---------------------------------------------------------------- the figure menu
// A figure is there with at least one tag that is shown and none that is excluded. The tags not shown are kept,
// not those shown: a tag made later is in the menu at once.

/** Which tags the menu goes by, as the settings «tagsOff» (not shown) and «tagsOut» (excluded) keep them: "A,B"; no tag has a comma. */
export interface TagFilter { tagsOff: string; tagsOut: string }
export const readTagList = (setting: string): string[] => setting.split(",").map((t) => t.trim()).filter(Boolean);
/** The list with the tag added, or without it if it was there. */
export const toggleTag = (setting: string, tag: string): string => {
  const list = readTagList(setting);
  return (list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]).join(",");
};
/** The tags a figure is in the menu for; none: it is not there. */
export function shownTags(book: TagBook, goal: Goal, { tagsOff, tagsOut }: TagFilter): string[] {
  const tags = tagsOf(book, goal), off = readTagList(tagsOff), out = readTagList(tagsOut);
  return tags.some((t) => out.includes(t)) ? [] : tags.filter((t) => !off.includes(t));
}

/** The menu: its tabs (none when not wanted), the one open, and whether each figure shows. */
export interface TagMenu { tabs: string[]; tab: string | null; shows: boolean[] }
/** asked: the tabs that would do, best first (the one last opened, those of the figure being played). */
export function tagMenu(book: TagBook, goals: Goal[], { filter, inTabs, asked }: { filter: TagFilter; inTabs: boolean; asked: (string | null)[] }): TagMenu {
  const each = goals.map((g) => shownTags(book, g, filter));
  if (!inTabs) return { tabs: [], tab: null, shows: each.map((tags) => tags.length > 0) };
  const tabs = book.tags.filter((t) => each.some((tags) => tags.includes(t)));
  const tab = asked.find((t) => t !== null && tabs.includes(t)) ?? tabs[0] ?? null;
  return { tabs, tab, shows: each.map((tags) => tab !== null && tags.includes(tab)) };
}

// ---------------------------------------------------------------- the server

const PAGE = DB_URL + "/figures/tags";
const KEPT = "kuedro.tags"; // its last answer, for when it does not answer

const isBook = (b: any): b is TagBook => Array.isArray(b?.tags) && !!b.figures && typeof b.figures === "object" && !Array.isArray(b.figures);

async function ask(method: string, query = "", body?: unknown): Promise<TagBook | null> {
  if (DB_URL === "off") return null;
  try {
    const r = await fetch(PAGE + query, {
      method, signal: AbortSignal.timeout(15000),
      ...(method === "GET" ? {} : { headers: jsonHeaders() }), ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const book: unknown = r.ok ? await r.json() : null;
    if (!isBook(book)) return null;
    try { localStorage.setItem(KEPT, JSON.stringify(book)); } catch { /* not kept */ }
    return book;
  } catch { return null; }
}

/** The last answer kept in this browser, or the two first tags alone. */
export function keptTags(): TagBook {
  try {
    const book: unknown = JSON.parse(localStorage.getItem(KEPT) || "null");
    return isBook(book) ? book : NO_TAGS;
  } catch { return NO_TAGS; }
}
// each gives the tags as they are now on the server, or null when it did not answer or refused
export const loadTags = () => ask("GET");
export const createTag = (name: string) => ask("POST", "", { name });
export const removeTag = (name: string) => ask("DELETE", "?" + new URLSearchParams({ name }));
export const giveTags = (code: string, tags: string[]) => ask("PUT", "", { code, tags });
/** A name as the server keeps it, "" if it is not one. */
export const cleanTag = (name: string): string => name.replace(/,/g, " ").replace(/\s+/g, " ").trim().slice(0, TAG_MAX).trim();
