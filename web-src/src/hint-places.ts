// «Aiuto» asks the database where a piece can go: its places in the solutions that hold the other pieces placed
// right, where they lie now. The piece itself is left out of the question, even when it lies in the figure.
import { dbQuery, type DbRow } from "./db.js";
import { hashColumn, inDatabase, key, placedHashes, solutionFromRow, solutionsWith, type Game, type Goal, type Piece } from "./game.js";
import { codeOf, newGoals } from "./goal-sources.js";
import { JOLLYS_SQL } from "./jolly-shapes.js";

const PLACES = 40, WAIT = 5000, REST = 30000; // places asked; ms for the answer; ms without asking after a failure
let downUntil = 0;

/** The question for one table: the places of the piece of this column, each once. */
export const placesSql = (table: string, where: string, column: string): string => `SELECT DISTINCT ${column} FROM ${table} WHERE ${where} LIMIT ${PLACES}`;

/** The figure as its table knows it, with the start of the condition; null: no table with a column for each piece has it. */
async function tableOf(goal: Goal, useNew: boolean) {
  if (inDatabase(goal)) return { goal, table: "solutions", where: `goal='${goal.name.replace(/'/g, "''")}'` };
  const row = useNew ? (await newGoals()).get(codeOf(goal)) : null;
  return row ? { goal: row, table: "solutionsNT", where: `goal=(SELECT name FROM goalsNT WHERE id=${row.row}) AND ${JOLLYS_SQL}` } : null;
}

async function ask(game: Game, piece: Piece, useNew: boolean): Promise<string[]> {
  const t = await tableOf(game.goal!, useNew);
  if (!t) return [];
  const column = hashColumn(piece);
  const rows: DbRow[] = await dbQuery(placesSql(t.table, t.where + solutionsWith(placedHashes(game, piece, t.goal)), column), { timeout: WAIT });
  if (!Array.isArray(rows)) throw new Error("bad answer");
  return rows.map((r) => solutionFromRow(t.goal, { [column]: r[column] })?.[column.slice(5)]).flatMap((cells) => (cells ? [cells.map(key).sort().join("|")] : []));
}

/** The places of the piece in the database, as the keys of Candidate (k). Empty when it has none or does not answer. */
export async function placesInDatabase(game: Game, piece: Piece, useNew: boolean): Promise<Set<string>> {
  if (!game.goal || Date.now() < downUntil) return new Set();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("late")), WAIT + 1000); });
    return new Set(await Promise.race([ask(game, piece, useNew), late]));
  } catch {
    downUntil = Date.now() + REST;
    return new Set();
  } finally { clearTimeout(timer); }
}
