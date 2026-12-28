// What the page /stats (stats-page.ts) knows of a search, without the page: the questions to the server (only SELECTs, on
// goalsNT_stats and goalsNT_part, written by SQLServer figure-search.js) and what the charts are made of: the ranges in the
// order the search meets them, where the solutions are on that way, and who worked on them. Tested in tests/search-stats.test.mjs.
import { dbQuery, textOfHex, type DbRow } from "./db.js";

/** The search of a figure (a row of goalsNT_stats). null: a page not updated took part, and did not say. */
export interface SearchInfo {
  goal: string; version: number; parts: number; nodes: number; finished: boolean;
  found: number | null; twins: number | null; different: number | null; shapes: number | null; ms: number | null;
  /** seconds from 1970 */
  started: number | null; updated: number | null;
}
/** A range of the search (a row of goalsNT_part). weight: how big, the ranges of the beginning being 1. share: how much of it is done. */
export interface Range {
  part: number; prefix: string; share: number; done: boolean; worker: string; weight: number;
  nodes: number; found: number; ms: number;
}

// ---- the questions

export const SEARCHES_SQL = "SELECT hex(goal) AS goal, version, parts, nodes, finished, found, twins, different, shapes, ms, started, updated FROM goalsNT_stats ORDER BY updated DESC";
const hexOf = (text: string): string => [...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, "0")).join("");
/** The name goes as hexadecimal digits: /query would spoil an accent. */
export const rangesSql = (goal: string): string =>
  `SELECT part, prefix, share, done, worker, weight, nodes, found, ms FROM goalsNT_part WHERE goal = CAST(X'${hexOf(goal)}' AS TEXT) ORDER BY part`;

const orNull = (v: unknown): number | null => (v == null ? null : Number(v));
/** 1: ready; 2: all searched too, the server is making its last check. */
const isOver = (finished: unknown): boolean => [1, 2].includes(Number(finished));
export const readSearches = (rows: DbRow[]): SearchInfo[] => rows.map((r) => ({
  goal: textOfHex(r.goal), version: Number(r.version), parts: Number(r.parts), nodes: Number(r.nodes), finished: isOver(r.finished),
  found: orNull(r.found), twins: orNull(r.twins), different: orNull(r.different), shapes: orNull(r.shapes), ms: orNull(r.ms), started: orNull(r.started), updated: orNull(r.updated),
}));
export const readRanges = (rows: DbRow[]): Range[] => rows.map((r) => ({
  part: Number(r.part), prefix: String(r.prefix ?? ""), share: Number(r.share), done: Number(r.done) === 1, worker: String(r.worker ?? ""),
  weight: Number(r.weight), nodes: Number(r.nodes), found: Number(r.found ?? 0), ms: Number(r.ms ?? 0),
}));

export const loadSearches = async (): Promise<SearchInfo[]> => readSearches(await dbQuery(SEARCHES_SQL));
export const loadRanges = async (goal: string): Promise<Range[]> => readRanges(await dbQuery(rangesSql(goal), { timeout: 120000 }));

// ---- the way of the search

/** How long a range is on the way. */
const sizeOf = (r: Range, measure: Measure): number => (measure === "tries" ? r.nodes : r.weight);

/**
 * The ranges in the order the search meets them. Those of the beginning are numbered so; the pieces of a range cut later
 * have the next free numbers, in order, and begin with its same rows: they come right after it, that keeps what was done before the cut.
 */
export function inOrder(ranges: Range[]): Range[] {
  const at = new Map(ranges.map((r) => [r.prefix, r])), inside = new Map<Range | null, Range[]>();
  for (const r of [...ranges].sort((a, b) => a.part - b.part)) {
    let parent: Range | null = null;
    for (let cut = r.prefix.lastIndexOf("."); cut > 0 && !parent; cut = r.prefix.lastIndexOf(".", cut - 1)) parent = at.get(r.prefix.slice(0, cut)) ?? null;
    if (!parent && r.prefix) parent = at.get("") ?? null;
    inside.set(parent, [...(inside.get(parent) ?? []), r]);
  }
  const out: Range[] = [];
  const add = (parent: Range | null) => { for (const r of inside.get(parent) ?? []) { out.push(r); add(r); } };
  add(null);
  return out;
}

/** How the way is measured: by the combinations to look at (a guess, known from the beginning), or by the tries made. */
export type Measure = "combinations" | "tries";
/** A stretch of the way, from and to 0 to 1. explored: how much of it, 0 to 1. */
export interface Stretch { from: number; to: number; found: number; nodes: number; explored: number }

/** The way in `n` equal stretches. The solutions of a range longer than a stretch are spread evenly on the part of it already done. */
export function stretches(ordered: Range[], measure: Measure, n: number): Stretch[] {
  const size = (r: Range) => sizeOf(r, measure), total = ordered.reduce((s, r) => s + size(r), 0);
  const out = Array.from({ length: n }, (_, i): Stretch => ({ from: i / n, to: (i + 1) / n, found: 0, nodes: 0, explored: 0 }));
  if (!total) return out;
  let before = 0;
  for (const r of ordered) {
    const from = before / total * n, long = size(r) / total * n * (measure === "tries" || r.done ? 1 : r.share);
    before += size(r);
    if (!long) { // nothing done, or a range so small that it has no length: all in one place
      const s = out[Math.min(n - 1, Math.floor(from))];
      s.found += r.found; s.nodes += r.nodes;
      continue;
    }
    for (let i = Math.min(n - 1, Math.floor(from)); i < n && i < from + long; i++) {
      const part = Math.min(i + 1, from + long) - Math.max(i, from);
      if (part <= 0) continue;
      out[i].explored += part;
      out[i].found += r.found * part / long;
      out[i].nodes += r.nodes * part / long;
    }
  }
  for (const s of out) s.explored = Math.min(1, s.explored);
  return out;
}

/** The place in the list of the range at a point of the way (0 to 1); -1 if there is none. */
export function rangeAt(ordered: Range[], measure: Measure, share: number): number {
  let left = share * ordered.reduce((s, r) => s + sizeOf(r, measure), 0), last = -1;
  for (const [i, r] of ordered.entries()) {
    const size = sizeOf(r, measure);
    if (!size) continue;
    last = i;
    if ((left -= size) < 0) break;
  }
  return last;
}

/** The share of the solutions found up to the end of each stretch, 0 to 1. */
export function growing(list: Stretch[]): number[] {
  const total = list.reduce((s, x) => s + x.found, 0);
  let sum = 0;
  return list.map((x) => { sum += x.found; return total ? sum / total : 0; });
}
/** How gathered the solutions are: the share of them in the richest `part` of the stretches. */
export function inRichest(list: Stretch[], part: number): number {
  const total = list.reduce((s, x) => s + x.found, 0), rich = list.map((x) => x.found).sort((a, b) => b - a).slice(0, Math.round(list.length * part));
  return total ? rich.reduce((a, b) => a + b, 0) / total : 0;
}

// ---- who worked, and how much each range gave

/** A station: a press of «Trova le soluzioni» in a page. name "": ranges left half done, that belong to nobody now. */
export interface Station { name: string; ranges: number; nodes: number; found: number; ms: number }
/** The stations, from the one that worked longest; the ranges of nobody last. */
export function stations(ranges: Range[]): Station[] {
  const all = new Map<string, Station>();
  for (const r of ranges) {
    if (!r.nodes && !r.done) continue; // only given, or to do
    const s = all.get(r.worker) ?? { name: r.worker, ranges: 0, nodes: 0, found: 0, ms: 0 };
    s.ranges++; s.nodes += r.nodes; s.found += r.found; s.ms += r.ms;
    all.set(r.worker, s);
  }
  return [...all.values()].sort((a, b) => +!a.name - +!b.name || b.ms - a.ms || b.nodes - a.nodes);
}

/** The finished ranges by how many solutions they gave: none, 1 to 9, 10 to 99... up to the biggest. */
export function byYield(ranges: Range[]): { from: number; to: number; ranges: number }[] {
  const done = ranges.filter((r) => r.done), most = done.reduce((m, r) => Math.max(m, r.found), 0);
  const out = [{ from: 0, to: 0, ranges: 0 }];
  for (let from = 1; from <= most; from *= 10) out.push({ from, to: from * 10 - 1, ranges: 0 });
  for (const r of done) out.find((b) => r.found <= b.to)!.ranges++;
  return out;
}
