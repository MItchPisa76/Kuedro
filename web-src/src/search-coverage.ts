// The solutions of the figures in every table of the database: how many, and whether they are all there.
// Only questions to the server and rules, no page (tests/search-coverage.test.mjs); shown on the cards of the menu
// (app/goal-menu.ts) and in the list of figures of build.html (build.ts).
import { SEARCH_VERSION } from "./cover-search.js";
import { dbQuery, textOfHex, type DbRow } from "./db.js";
import { shapeCode, shapeCodeOf } from "./figures.js";
import type { Goal } from "./game.js";
import { SOURCE_NAMES, newGoals, type Origin, type Source } from "./goal-sources.js";
import { locale, t } from "./i18n.js";
import type { Known } from "./solution-counts.js";
import { newTotals } from "./solutions-db.js";

/**
 * done: every solution is there; checking: all searched, the server is making its last check; open: not all, or nobody
 * knows; error: the database did not say, or its check found something wrong; none: the figure is in no table;
 * waiting: not answered yet. share: how much is there, 0 to 1; missing when it is not known.
 * brief: the state in a word or two, empty when there is nothing to say; why: the whole sentence.
 */
export interface Coverage { is: "done" | "checking" | "open" | "error" | "none" | "waiting"; share?: number; brief: string; why: string }

/** goalsNT_stats.finished, by its number: redo = the last check found fewer solutions than the search did, or wrong ones. */
const STATES = ["open", "done", "checking", "redo"] as const;
/** The search of a figure («Trova le soluzioni» in build.html). found: its solutions, those with a shape the jolly has. */
export interface Search { version: number; state: (typeof STATES)[number]; found: number; share: number }
/** The searches by the code of the shape: the figures with the same one have them in common; null: that table could not be read. */
export interface Searches { goalsNT: Map<string, Search> | null }

const SHARE = "MIN(1.0, COALESCE((SELECT SUM(share * weight) FROM goalsNT_part WHERE goalsNT_part.goal = goalsNT_stats.goal), 0) / MAX(parts, 1))";
const NEW_SQL = `SELECT hex(goal) AS goal, version, finished, found, CASE WHEN finished THEN 1 ELSE ${SHARE} END AS share FROM goalsNT_stats`;
const readSearch = (r: DbRow, found: number): Search => ({ version: Number(r.version), state: STATES[Number(r.finished)] ?? "open", found, share: Number(r.share) || 0 });
async function rowsOf(sql: string): Promise<DbRow[]> {
  const rows = await dbQuery(sql);
  if (!Array.isArray(rows)) throw new Error("bad answer");
  return rows;
}
async function newSearches(): Promise<Map<string, Search>> {
  const [rows, goals] = await Promise.all([rowsOf(NEW_SQL), newGoals()]);
  const byName = new Map([...goals].map(([code, { name, row }]) => [name, { code, row }]));
  // the statistics know the number; only those of an old search lack it, and counting the solutions is slow
  const counted = rows.some((r) => r.found == null) ? await newTotals() : null;
  return new Map(rows.flatMap((r) => {
    const g = byName.get(textOfHex(r.goal));
    return g ? [[shapeCode(g.code), readSearch(r, r.found == null ? counted?.get(g.row) ?? 0 : Number(r.found))] as const] : [];
  }));
}
/** Every table, also one the menu does not read the figures from: it may have solutions of theirs. Never throws. */
export async function loadSearches(): Promise<Searches> {
  return { goalsNT: await newSearches().catch(() => null) };
}

const noAnswer = (): Coverage => ({ is: "error", brief: t("errore"), why: t("errore: il database non risponde o la tabella non si legge") });
const never = (): Coverage => ({ is: "open", brief: t("incompleto?"), why: t("ricerca delle soluzioni mai avviata, non si sa se sono tutte") });
const number = (n: number) => n.toLocaleString(locale());
/** "37%": never 100% before the end. */
export const percent = (share: number): string => `${Math.min(99.9, Math.floor(share * 1000) / 10).toLocaleString(locale())}%`;

function ofSearch(s: Search | undefined, version: number): Coverage {
  if (!s || (!s.version && !s.share)) return never();
  if (s.version < version) return { is: "open", brief: t("da rifare"), why: t("ricerca da rifare con il metodo nuovo") };
  switch (s.state) {
    case "done": return { is: "done", share: 1, brief: "", why: t("ricerca delle soluzioni completata") };
    case "checking": return { is: "checking", share: 1, brief: t("in riflessione"), why: t("ricerca finita, il server sta facendo il controllo finale") };
    case "redo": return { is: "error", brief: t("da rifare"), why: t("il controllo finale ha trovato soluzioni mancanti o sbagliate: ricerca da rifare") };
    default: return { is: "open", share: s.share, brief: percent(s.share), why: t("ricerca delle soluzioni non completata, esplorato {share}", { share: percent(s.share) }) };
  }
}

/** What the database said of the solutions of a figure in the table of the Unity game. */
export interface UnityCount { total: number; answered: boolean }
/** From solution-counts.ts, without the number of the game's file. */
export const unityCount = (known?: Known): UnityCount => ({ total: !known || known.origin === "file" ? 0 : known.total, answered: !!known?.answered });

/** The coverage of a figure in a table. unity: its solutions in `goals`; searches: null until they are asked. */
export function coverageOf(goal: Goal, origin: Origin, { total, answered }: UnityCount, searches: Searches | null): Coverage {
  if (origin === "file" || origin === "browser") return { is: "none", brief: "", why: "" };
  if (!searches) return { is: "waiting", brief: "", why: "" };
  if (origin !== "goals") {
    const list = searches[origin];
    return list ? ofSearch(list.get(shapeCodeOf(goal)), origin === "goalsNT" ? SEARCH_VERSION : 0) : noAnswer();
  }
  // `goals`: its table (solutions) says nothing of a search. The one done from build.html on the same shape knows how many there are
  if (!answered && (!total || !searches.goalsNT)) return noAnswer();
  const s = searches.goalsNT?.get(shapeCodeOf(goal));
  if (s?.state !== "done" || s.version < SEARCH_VERSION || !s.found) return { is: "open", brief: t("incompleto?"), why: t("non si sa se le soluzioni sono tutte: la ricerca di «Crea una figura» non è completata") };
  return total >= s.found ? { is: "done", share: 1, brief: "", why: t("le soluzioni ci sono tutte") }
    : { is: "open", share: total / s.found, brief: percent(total / s.found), why: t("ci sono {n} soluzioni su {all}, il {share}", { n: number(total), all: number(s.found), share: percent(total / s.found) }) };
}

/** The solutions of a figure in one table; total: null when it is not known. */
export interface TableState extends Coverage { table: Origin; total: number | null }
/** First the table the figure comes from, then every other one that has solutions of the same shape. */
export function tableStates(goal: Goal, origin: Origin, unity: UnityCount, searches: Searches | null): TableState[] {
  const totalIn = (table: Origin): number | null => {
    if (table === "goals") return unity.answered || unity.total ? unity.total : null;
    const list = table === "goalsNT" ? searches?.goalsNT : null;
    return list ? list.get(shapeCodeOf(goal))?.found ?? 0 : null;
  };
  const tables: Origin[] = [origin, ...SOURCE_NAMES.filter((t) => t !== origin && totalIn(t))];
  return tables.map((table) => ({ table, total: totalIn(table), ...coverageOf(goal, table, unity, searches) }));
}
/** "goalsNT 12.345 · 40%" */
export const stateText = ({ table, total, brief }: TableState): string => table + (total === null ? "" : ` ${number(total)}`) + (brief && ` · ${brief}`);
