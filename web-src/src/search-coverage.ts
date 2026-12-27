// How complete the solutions of the figures are in the database: the colour of the table's name on the cards of the menu.
// Only questions to the server and rules, no page (tests/search-coverage.test.mjs); the cards are painted by app/goal-menu.ts.
import { SEARCH_VERSION } from "./cover-search.js";
import { dbQuery, textOfHex, type DbRow } from "./db.js";
import { inDatabase, type Goal } from "./game.js";
import { codeOf, newGoals, type Origin, type Source } from "./goal-sources.js";

/**
 * done: every solution is there; open: not all, or nobody knows; error: the database did not say; none: the figure is in
 * no table; waiting: not answered yet. share: how much is there, 0 to 1; missing when it is not known.
 */
export interface Coverage { is: "done" | "open" | "error" | "none" | "waiting"; share?: number; why: string }

/** The search of a figure («Trova le soluzioni» in build.html). found: its solutions, those with a shape the jolly has. */
export interface Search { version: number; finished: boolean; found: number | null; share: number }
/** The searches by the code of the figure; null: that table could not be read. */
export interface Searches { goalsNT: Map<string, Search> | null; figures: Map<string, Search> | null }

const SHARE = "MIN(1.0, COALESCE((SELECT SUM(share * weight) FROM goalsNT_part WHERE goalsNT_part.goal = goalsNT_stats.goal), 0) / MAX(parts, 1))";
const NEW_SQL = `SELECT hex(goal) AS goal, version, finished, found, CASE WHEN finished THEN 1 ELSE ${SHARE} END AS share FROM goalsNT_stats`;
const FIRST_SQL = "SELECT code, version, finished, CASE WHEN finished THEN 1 ELSE COALESCE((SELECT SUM(share) FROM figure_parts WHERE figure_parts.code = figure_searches.code), 0) / MAX(parts, 1) END AS share FROM figure_searches";

const readSearch = (r: DbRow): Search =>
  ({ version: Number(r.version), finished: Number(r.finished) === 1, found: r.found == null ? null : Number(r.found), share: Number(r.share) || 0 });
async function rowsOf(sql: string): Promise<DbRow[]> {
  const rows = await dbQuery(sql);
  if (!Array.isArray(rows)) throw new Error("bad answer");
  return rows;
}
async function newSearches(): Promise<Map<string, Search>> {
  const [rows, goals] = await Promise.all([rowsOf(NEW_SQL), newGoals()]);
  const codes = new Map([...goals].map(([code, g]) => [g.name, code]));
  return new Map(rows.map((r) => [codes.get(textOfHex(r.goal)) ?? "", readSearch(r)]));
}
const firstSearches = async () => new Map((await rowsOf(FIRST_SQL)).map((r) => [String(r.code), readSearch(r)]));

/** Asked for the tables read by the menu; never throws. goalsNT always: it knows the searches of the shapes of `goals` too. */
export async function loadSearches(on: Source[]): Promise<Searches> {
  const [goalsNT, figures] = await Promise.all([newSearches().catch(() => null), on.includes("figures") ? firstSearches().catch(() => null) : null]);
  return { goalsNT, figures };
}

const NO_ANSWER: Coverage = { is: "error", why: "errore: il database non risponde o la tabella non si legge" };
const NEVER: Coverage = { is: "open", why: "ricerca delle soluzioni mai avviata, non si sa se sono tutte" };
/** "37%": never 100% before the end. */
export const percent = (share: number): string => `${Math.min(99.9, Math.floor(share * 1000) / 10).toLocaleString("it-IT")}%`;

function ofSearch(s: Search | undefined, version: number | null): Coverage {
  if (!s) return NEVER;
  if (version !== null && s.version < version) return { is: "open", why: "ricerca da rifare con il metodo nuovo" };
  return s.finished ? { is: "done", share: 1, why: "ricerca delle soluzioni completata" }
    : { is: "open", share: s.share, why: `ricerca delle soluzioni non completata, esplorato ${percent(s.share)}` };
}

/**
 * The coverage of a figure in the table its card names. total: its solutions in the database; answered: whether the
 * database gave that number. searches: null until they are asked.
 */
export function coverageOf(goal: Goal, origin: Origin, { total, answered }: { total: number; answered: boolean }, searches: Searches | null): Coverage {
  if (origin === "file" || origin === "browser") return { is: "none", why: "" };
  if (!searches) return { is: "waiting", why: "" };
  if (origin === "goalsNT" || origin === "figures") {
    const list = searches[origin];
    return list ? ofSearch(list.get(codeOf(goal)), origin === "goalsNT" ? SEARCH_VERSION : null) : NO_ANSWER;
  }
  // `goals`: its table (solutions) says nothing of a search. The one done from build.html on the same shape knows how many there are
  if (!inDatabase(goal) || (!answered && !searches.goalsNT)) return NO_ANSWER;
  const s = searches.goalsNT?.get(codeOf(goal));
  if (!s?.finished || s.version < SEARCH_VERSION || !s.found) return { is: "open", why: "non si sa se le soluzioni sono tutte: la ricerca di «Crea una figura» non è completata" };
  return total >= s.found ? { is: "done", share: 1, why: "le soluzioni ci sono tutte" }
    : { is: "open", share: total / s.found, why: `ci sono ${total.toLocaleString("it-IT")} soluzioni su ${s.found.toLocaleString("it-IT")}, il ${percent(total / s.found)}` };
}
