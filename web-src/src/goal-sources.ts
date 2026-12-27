// Where the game reads the figures and their solutions from, chosen in ⚙ (setting «sources»): the tables of the server's
// database. The figures of `goals` come with the game (data/goals.json); the others are asked when the menu opens.
import { dbQuery, textOfHex } from "./db.js";
import { codeOf, encodeFigure, toGoal } from "./figures.js";
import { goalsFromUnity, inDatabase, type Goal } from "./game.js";
import { readOpts, type LevelOptions } from "./level-options.js";
import { sharedFigures } from "./shared-figures.js";

/** Each table of figures, with that of its solutions. */
export const SOURCES = {
  goals: "Le figure del gioco; le loro soluzioni sono nella tabella solutions",
  goalsNT: "Le figure create con «Crea una figura»; le loro soluzioni sono nella tabella solutionsNT",
  figures: "La prima tabella delle figure create, con le soluzioni in figure_solutions: sarà eliminata",
} as const;
export type Source = keyof typeof SOURCES;
export const SOURCE_NAMES = Object.keys(SOURCES) as Source[];

/** The setting ("goals,goalsNT") as a list, and with a source turned on or off: one at least stays on. */
export const readSources = (setting: string): Source[] => {
  const on = setting.split(",").map((s) => s.trim());
  const list = SOURCE_NAMES.filter((s) => on.includes(s));
  return list.length ? list : ["goals"];
};
export const toggleSource = (setting: string, source: Source): string => {
  const on = readSources(setting), next = on.includes(source) ? on.filter((s) => s !== source) : [...on, source];
  return (next.length ? next : on).join(",");
};

// ---------------------------------------------------------------- the table goalsNT

/** A row of goalsNT: its name, its cells and their ids (goalsFromUnity). row: the id of the figure its solutions go by, the first with its shape. */
export type NewGoal = Pick<Goal, "name" | "cells" | "ids" | "level" | "opts"> & { row: number };
let asked: Promise<Map<string, NewGoal>> | null = null;
/** Its figures by code, in the order of their levels; asked once. Throws if the server does not answer or has no such table. */
export function newGoals(): Promise<Map<string, NewGoal>> {
  asked ??= dbQuery("SELECT id, hex(name) AS name, hashSeeds, level, hex(opts) AS opts FROM goalsNT").then((answer) => {
    if (!Array.isArray(answer)) throw new Error("bad answer");
    const rows = answer.map((r) => ({ ...r, name: textOfHex(r.name) }));
    const of = new Map(answer.map((r, i) => [rows[i].name, { id: Number(r.id), opts: readOpts(textOfHex(r.opts)) }]));
    const list = goalsFromUnity(rows).map((goal) => {
      const { id, opts } = of.get(goal.name)!, clone = Number(opts.clone) || 1, shape = encodeFigure(goal.cells);
      return { goal, id, opts, clone, shape, code: clone > 1 ? `${shape}.${clone}` : shape };
    });
    const first = new Map<string, number>();
    for (const { shape, id } of [...list].sort((a, b) => a.clone - b.clone)) if (!first.has(shape)) first.set(shape, id);
    return new Map(list.map(({ goal, opts, shape, code }) => [code, { ...goal, opts, row: first.get(shape)! }]));
  });
  asked.catch(() => { asked = null; }); // asked again the next time
  return asked;
}

/** The table changed: asked again the next time. */
export const forgetNewGoals = (): void => { asked = null; };

// ---------------------------------------------------------------- the figures of a source

/** The figures of a source as goals of the game (not of `goals`: they are there already). null: goalsNT cannot be read. */
export async function goalsOf(source: Exclude<Source, "goals">): Promise<Goal[] | null> {
  const list: { goal: Goal | null; level?: number; opts?: LevelOptions }[] = [];
  if (source === "figures") for (const f of await sharedFigures()) list.push({ goal: toGoal(f) });
  else {
    const table = await newGoals().catch(() => null);
    if (!table) return null;
    for (const [code, { name, level, opts }] of table) list.push({ goal: toGoal({ title: name, code, solution: null }), level, opts });
  }
  return list.flatMap(({ goal, level, opts }) => (goal ? [{ ...goal, shared: true, source, ...(level === undefined ? {} : { level }), ...(opts ? { opts } : {}) }] : []));
}

/** Whether each figure is in the menu with these sources: the player's own always, and each one once (the first). */
export function shownGoals(goals: Goal[], on: Source[]): boolean[] {
  const seen = new Set<string>();
  return goals.map((g) => {
    const source = g.source ?? (g.custom ? null : "goals");
    if (source && !on.includes(source)) return false;
    const code = codeOf(g);
    return !seen.has(code) && !!seen.add(code);
  });
}

/** Where the menu says a figure comes from: its table; "file": it only comes with the game; "browser": only kept in this one. */
export type Origin = Source | "file" | "browser";
export const ORIGINS: Record<Origin, string> = {
  goals: "Dalla tabella goals; le soluzioni sono in solutions",
  goalsNT: "Dalla tabella goalsNT; le soluzioni sono in solutionsNT",
  figures: "Dalla tabella figures; le soluzioni sono in figure_solutions",
  file: "Dal file del gioco: non è in nessuna delle tabelle lette",
  browser: "Solo in questo browser: non è in nessuna delle tabelle lette",
};
/** The origin of each figure. One of the game's file or of the player that a table has too (hidden, as a second one) comes from that table. */
export function originsOf(goals: Goal[], on: Source[]): Origin[] {
  const tables = new Map<string, Source>();
  for (const g of goals) if (g.source && on.includes(g.source) && !tables.has(codeOf(g))) tables.set(codeOf(g), g.source);
  return goals.map((g) => (inDatabase(g) ? "goals" : g.source ?? tables.get(codeOf(g)) ?? (g.custom ? "browser" : "file")));
}
