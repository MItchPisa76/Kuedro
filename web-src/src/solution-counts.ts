// How many solutions a figure has, and where the number comes from. The database always wins, also for a figure
// that data/goals.json has too; its last answer, kept in the browser (cache), stands in when it does not answer;
// the file comes last. No page and no network here: app.ts gives both (tests/solution-counts.test.mjs).
import type { Goal, Solution } from "./game.js";
import { locale, t } from "./i18n.js";

export type Origin = "database" | "cache" | "file";
export interface Known {
  /** 0: nobody knows */
  total: number;
  origin: Origin;
  /** when the database gave the number (not for the file) */
  at?: number;
  /** the database answered, and nothing it was asked since has failed */
  answered: boolean;
}
/** What the database is asked; every call may fail (throw). */
export interface Database {
  total(goal: Goal): Promise<number>;
  /** many figures at once, for the menu; one missing from the answer has none */
  totals(goals: Goal[]): Promise<Map<string, number>>;
  /** the solution at an index (0-based) */
  solution(goal: Goal, index: number): Promise<Solution | null>;
}
interface Entry { total: number; at: number }

const KEY = "kuedro.counts";
/** The menu does not ask again for numbers younger than this: counting all the figures is slow on the server. */
const MENU_AGE = 60 * 60 * 1000;

export class SolutionCounts {
  private readonly entries: Map<string, Entry>;
  private readonly fresh = new Set<string>(); // the figures the database answered for in this visit

  constructor(
    private readonly db: Database,
    private readonly store: { get(k: string): string | null; set(k: string, v: string): void },
    private readonly now: () => number = Date.now,
  ) {
    this.entries = new Map(Object.entries(readEntries(store.get(KEY))));
  }

  /** The best number known now, without asking. */
  known(goal: Goal): Known {
    const e = this.entries.get(goal.name), answered = this.fresh.has(goal.name);
    if (e?.total) return { total: e.total, origin: answered ? "database" : "cache", at: e.at, answered };
    return { total: goal.solutions || goal.stored?.length || 0, origin: "file", answered };
  }

  /** The number, asked to the database unless it already answered in this visit. Never throws. */
  async count(goal: Goal): Promise<Known> {
    if (!this.fresh.has(goal.name)) {
      try { this.keep([[goal.name, await this.db.total(goal)]]); } catch { /* the cache or the file */ }
    }
    return this.known(goal);
  }

  /** The numbers of the menu, asked together; true if the database answered. */
  async countAll(goals: Goal[]): Promise<boolean> {
    const old = goals.filter((g) => !(this.now() - (this.entries.get(g.name)?.at ?? -Infinity) < MENU_AGE));
    if (!old.length) return false;
    try {
      const totals = await this.db.totals(old);
      this.keep(old.map((g) => [g.name, totals.get(g.name) ?? 0]));
      return true;
    } catch { return false; }
  }

  /** The database's solution at an index, or null; a failure makes its number a cached one. */
  async solution(goal: Goal, index: number): Promise<Solution | null> {
    try { return await this.db.solution(goal, index); } catch { this.fresh.delete(goal.name); return null; }
  }

  private keep(totals: [string, number][]) {
    for (const [name, total] of totals) {
      if (!(total >= 0)) throw new Error("bad count");
      this.entries.set(name, { total, at: this.now() });
      this.fresh.add(name);
    }
    this.store.set(KEY, JSON.stringify(Object.fromEntries(this.entries)));
  }
}

function readEntries(text: string | null): Record<string, Entry> {
  try {
    const all = Object.entries(JSON.parse(text || "{}") as Record<string, Entry>);
    return Object.fromEntries(all.filter(([, e]) => e && e.total >= 0 && e.at > 0));
  } catch { return {}; }
}

const number = (n: number) => n.toLocaleString(locale());
export const solutionsWord = (n: number): string => (n === 1 ? t("1 soluzione") : t("{n} soluzioni", { n: number(n) }));

/** The line of «Soluzione da giocare»: how many solutions there are and where the number comes from. */
export function countText({ total, origin, at }: Known): string {
  if (!total) return t("Soluzioni esistenti: numero non ancora noto");
  const read = origin === "cache" && at ? " " + t("(letta dal database il {when})", { when: new Date(at).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }) }) : "";
  return t("Soluzioni esistenti: {n} · origine dati: {origin}", { n: number(total), origin: { database: t("database"), cache: t("cache"), file: t("file del gioco") }[origin] }) + read;
}
