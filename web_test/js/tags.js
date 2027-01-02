// The tags of the figures: which exist and which each figure has, on the game's server (SQLServer figure-tags.js,
// /figures/tags), made and given in build.html, used by the figure menu of the game. No page here (tests/tags.test.mjs).
// A figure the server knows no tags of has its first one: ORIGIN for those of the Unity database, CUSTOM for all the others.
import { jsonHeaders } from "./auth.js?v=87cf3ecd36";
import { DB_URL } from "./db.js?v=87cf3ecd36";
import { codeOf } from "./figures.js?v=87cf3ecd36";
import { inDatabase } from "./game.js?v=87cf3ecd36";
export const ORIGIN = "Origin";
export const CUSTOM = "Custom";
/** These two always exist. */
export const isBaseTag = (tag) => tag === ORIGIN || tag === CUSTOM;
export const TAG_MAX = 20;
export const NO_TAGS = { tags: [ORIGIN, CUSTOM], figures: {} };
export const firstTag = (goal) => (inDatabase(goal) ? ORIGIN : CUSTOM);
/** The tags of the figure with this code; goal: the game's figure, if it is one. */
export const tagsOfCode = (book, code, goal) => book.figures[code]?.length ? book.figures[code] : [firstTag(goal)];
export const tagsOf = (book, goal) => tagsOfCode(book, codeOf(goal), goal);
export const readTagList = (setting) => setting.split(",").map((t) => t.trim()).filter(Boolean);
/** The list with the tag added, or without it if it was there. */
export const toggleTag = (setting, tag) => {
    const list = readTagList(setting);
    return (list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]).join(",");
};
/** The tags a figure is in the menu for; none: it is not there. */
export function shownTags(book, goal, { tagsOff, tagsOut }) {
    const tags = tagsOf(book, goal), off = readTagList(tagsOff), out = readTagList(tagsOut);
    return tags.some((t) => out.includes(t)) ? [] : tags.filter((t) => !off.includes(t));
}
/** asked: the tabs that would do, best first (the one last opened, those of the figure being played). */
export function tagMenu(book, goals, { filter, inTabs, asked }) {
    const each = goals.map((g) => shownTags(book, g, filter));
    if (!inTabs)
        return { tabs: [], tab: null, shows: each.map((tags) => tags.length > 0) };
    const tabs = book.tags.filter((t) => each.some((tags) => tags.includes(t)));
    const tab = asked.find((t) => t !== null && tabs.includes(t)) ?? tabs[0] ?? null;
    return { tabs, tab, shows: each.map((tags) => tab !== null && tags.includes(tab)) };
}
// ---------------------------------------------------------------- the server
const PAGE = DB_URL + "/figures/tags";
const KEPT = "kuedro.tags"; // its last answer, for when it does not answer
const isBook = (b) => Array.isArray(b?.tags) && !!b.figures && typeof b.figures === "object" && !Array.isArray(b.figures);
async function ask(method, query = "", body) {
    if (DB_URL === "off")
        return null;
    try {
        const r = await fetch(PAGE + query, {
            method, signal: AbortSignal.timeout(15000),
            ...(method === "GET" ? {} : { headers: jsonHeaders() }), ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const book = r.ok ? await r.json() : null;
        if (!isBook(book))
            return null;
        try {
            localStorage.setItem(KEPT, JSON.stringify(book));
        }
        catch { /* not kept */ }
        return book;
    }
    catch {
        return null;
    }
}
/** The last answer kept in this browser, or the two first tags alone. */
export function keptTags() {
    try {
        const book = JSON.parse(localStorage.getItem(KEPT) || "null");
        return isBook(book) ? book : NO_TAGS;
    }
    catch {
        return NO_TAGS;
    }
}
// each gives the tags as they are now on the server, or null when it did not answer or refused
export const loadTags = () => ask("GET");
export const createTag = (name) => ask("POST", "", { name });
export const removeTag = (name) => ask("DELETE", "?" + new URLSearchParams({ name }));
export const giveTags = (code, tags) => ask("PUT", "", { code, tags });
/** A name as the server keeps it, "" if it is not one. */
export const cleanTag = (name) => name.replace(/,/g, " ").replace(/\s+/g, " ").trim().slice(0, TAG_MAX).trim();
