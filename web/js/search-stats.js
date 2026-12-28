// What the page /stats (stats-page.ts) knows of a search, without the page: the questions to the server (only SELECTs, on
// goalsNT_stats and goalsNT_part, written by SQLServer figure-search.js) and what the charts are made of: the ranges in the
// order the search meets them, where the solutions are on that way, and who worked on them. Tested in tests/search-stats.test.mjs.
import { dbQuery, textOfHex } from "./db.js?v=b906f6912f";
// ---- the questions
export const SEARCHES_SQL = "SELECT hex(goal) AS goal, version, parts, nodes, finished, found, twins, different, shapes, ms, started, updated FROM goalsNT_stats ORDER BY updated DESC";
const hexOf = (text) => [...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, "0")).join("");
/** The name goes as hexadecimal digits: /query would spoil an accent. */
export const rangesSql = (goal) => `SELECT part, prefix, share, done, worker, weight, nodes, found, ms FROM goalsNT_part WHERE goal = CAST(X'${hexOf(goal)}' AS TEXT) ORDER BY part`;
const orNull = (v) => (v == null ? null : Number(v));
/** 1: ready; 2: all searched too, the server is making its last check. */
const isOver = (finished) => [1, 2].includes(Number(finished));
export const readSearches = (rows) => rows.map((r) => ({
    goal: textOfHex(r.goal), version: Number(r.version), parts: Number(r.parts), nodes: Number(r.nodes), finished: isOver(r.finished),
    found: orNull(r.found), twins: orNull(r.twins), different: orNull(r.different), shapes: orNull(r.shapes), ms: orNull(r.ms), started: orNull(r.started), updated: orNull(r.updated),
}));
export const readRanges = (rows) => rows.map((r) => ({
    part: Number(r.part), prefix: String(r.prefix ?? ""), share: Number(r.share), done: Number(r.done) === 1, worker: String(r.worker ?? ""),
    weight: Number(r.weight), nodes: Number(r.nodes), found: Number(r.found ?? 0), ms: Number(r.ms ?? 0),
}));
export const loadSearches = async () => readSearches(await dbQuery(SEARCHES_SQL));
export const loadRanges = async (goal) => readRanges(await dbQuery(rangesSql(goal), { timeout: 120000 }));
// ---- the way of the search
/** How long a range is on the way. */
const sizeOf = (r, measure) => (measure === "tries" ? r.nodes : r.weight);
/**
 * The ranges in the order the search meets them. Those of the beginning are numbered so; the pieces of a range cut later
 * have the next free numbers, in order, and begin with its same rows: they come right after it, that keeps what was done before the cut.
 */
export function inOrder(ranges) {
    const at = new Map(ranges.map((r) => [r.prefix, r])), inside = new Map();
    for (const r of [...ranges].sort((a, b) => a.part - b.part)) {
        let parent = null;
        for (let cut = r.prefix.lastIndexOf("."); cut > 0 && !parent; cut = r.prefix.lastIndexOf(".", cut - 1))
            parent = at.get(r.prefix.slice(0, cut)) ?? null;
        if (!parent && r.prefix)
            parent = at.get("") ?? null;
        inside.set(parent, [...(inside.get(parent) ?? []), r]);
    }
    const out = [];
    const add = (parent) => { for (const r of inside.get(parent) ?? []) {
        out.push(r);
        add(r);
    } };
    add(null);
    return out;
}
/** The way in `n` equal stretches. The solutions of a range longer than a stretch are spread evenly on the part of it already done. */
export function stretches(ordered, measure, n) {
    const size = (r) => sizeOf(r, measure), total = ordered.reduce((s, r) => s + size(r), 0);
    const out = Array.from({ length: n }, (_, i) => ({ from: i / n, to: (i + 1) / n, found: 0, nodes: 0, explored: 0 }));
    if (!total)
        return out;
    let before = 0;
    for (const r of ordered) {
        const from = before / total * n, long = size(r) / total * n * (measure === "tries" || r.done ? 1 : r.share);
        before += size(r);
        if (!long) { // nothing done, or a range so small that it has no length: all in one place
            const s = out[Math.min(n - 1, Math.floor(from))];
            s.found += r.found;
            s.nodes += r.nodes;
            continue;
        }
        for (let i = Math.min(n - 1, Math.floor(from)); i < n && i < from + long; i++) {
            const part = Math.min(i + 1, from + long) - Math.max(i, from);
            if (part <= 0)
                continue;
            out[i].explored += part;
            out[i].found += r.found * part / long;
            out[i].nodes += r.nodes * part / long;
        }
    }
    for (const s of out)
        s.explored = Math.min(1, s.explored);
    return out;
}
/** The place in the list of the range at a point of the way (0 to 1); -1 if there is none. */
export function rangeAt(ordered, measure, share) {
    let left = share * ordered.reduce((s, r) => s + sizeOf(r, measure), 0), last = -1;
    for (const [i, r] of ordered.entries()) {
        const size = sizeOf(r, measure);
        if (!size)
            continue;
        last = i;
        if ((left -= size) < 0)
            break;
    }
    return last;
}
/** The share of the solutions found up to the end of each stretch, 0 to 1. */
export function growing(list) {
    const total = list.reduce((s, x) => s + x.found, 0);
    let sum = 0;
    return list.map((x) => { sum += x.found; return total ? sum / total : 0; });
}
/** How gathered the solutions are: the share of them in the richest `part` of the stretches. */
export function inRichest(list, part) {
    const total = list.reduce((s, x) => s + x.found, 0), rich = list.map((x) => x.found).sort((a, b) => b - a).slice(0, Math.round(list.length * part));
    return total ? rich.reduce((a, b) => a + b, 0) / total : 0;
}
/** The stations, from the one that worked longest; the ranges of nobody last. */
export function stations(ranges) {
    const all = new Map();
    for (const r of ranges) {
        if (!r.nodes && !r.done)
            continue; // only given, or to do
        const s = all.get(r.worker) ?? { name: r.worker, ranges: 0, nodes: 0, found: 0, ms: 0 };
        s.ranges++;
        s.nodes += r.nodes;
        s.found += r.found;
        s.ms += r.ms;
        all.set(r.worker, s);
    }
    return [...all.values()].sort((a, b) => +!a.name - +!b.name || b.ms - a.ms || b.nodes - a.nodes);
}
/** The finished ranges by how many solutions they gave: none, 1 to 9, 10 to 99... up to the biggest. */
export function byYield(ranges) {
    const done = ranges.filter((r) => r.done), most = done.reduce((m, r) => Math.max(m, r.found), 0);
    const out = [{ from: 0, to: 0, ranges: 0 }];
    for (let from = 1; from <= most; from *= 10)
        out.push({ from, to: from * 10 - 1, ranges: 0 });
    for (const r of done)
        out.find((b) => r.found <= b.to).ranges++;
    return out;
}
