import { locale, t } from "./i18n.js?v=7bd3fc2a4b";
const KEY = "kuedro.counts";
/** The menu does not ask again for numbers younger than this: counting all the figures is slow on the server. */
const MENU_AGE = 60 * 60 * 1000;
export class SolutionCounts {
    db;
    store;
    now;
    entries;
    fresh = new Set(); // the figures the database answered for in this visit
    constructor(db, store, now = Date.now) {
        this.db = db;
        this.store = store;
        this.now = now;
        this.entries = new Map(Object.entries(readEntries(store.get(KEY))));
    }
    /** The best number known now, without asking. */
    known(goal) {
        const e = this.entries.get(goal.name), answered = this.fresh.has(goal.name);
        if (e?.total)
            return { total: e.total, origin: answered ? "database" : "cache", at: e.at, answered };
        return { total: goal.solutions || goal.stored?.length || 0, origin: "file", answered };
    }
    /** The number, asked to the database unless it already answered in this visit. Never throws. */
    async count(goal) {
        if (!this.fresh.has(goal.name)) {
            try {
                this.keep([[goal.name, await this.db.total(goal)]]);
            }
            catch { /* the cache or the file */ }
        }
        return this.known(goal);
    }
    /** The numbers of the menu, asked together; true if the database answered. */
    async countAll(goals) {
        const old = goals.filter((g) => !(this.now() - (this.entries.get(g.name)?.at ?? -Infinity) < MENU_AGE));
        if (!old.length)
            return false;
        try {
            const totals = await this.db.totals(old);
            this.keep(old.map((g) => [g.name, totals.get(g.name) ?? 0]));
            return true;
        }
        catch {
            return false;
        }
    }
    /** The database's solution at an index, or null; a failure makes its number a cached one. */
    async solution(goal, index) {
        try {
            return await this.db.solution(goal, index);
        }
        catch {
            this.fresh.delete(goal.name);
            return null;
        }
    }
    keep(totals) {
        for (const [name, total] of totals) {
            if (!(total >= 0))
                throw new Error("bad count");
            this.entries.set(name, { total, at: this.now() });
            this.fresh.add(name);
        }
        this.store.set(KEY, JSON.stringify(Object.fromEntries(this.entries)));
    }
}
function readEntries(text) {
    try {
        const all = Object.entries(JSON.parse(text || "{}"));
        return Object.fromEntries(all.filter(([, e]) => e && e.total >= 0 && e.at > 0));
    }
    catch {
        return {};
    }
}
const number = (n) => n.toLocaleString(locale());
export const solutionsWord = (n) => (n === 1 ? t("1 soluzione") : t("{n} soluzioni", { n: number(n) }));
/** The line of «Soluzione da giocare»: how many solutions there are and where the number comes from. */
export function countText({ total, origin, at }) {
    if (!total)
        return t("Soluzioni esistenti: numero non ancora noto");
    const read = origin === "cache" && at ? " " + t("(letta dal database il {when})", { when: new Date(at).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }) }) : "";
    return t("Soluzioni esistenti: {n} · origine dati: {origin}", { n: number(total), origin: { database: t("database"), cache: t("cache"), file: t("file del gioco") }[origin] }) + read;
}
