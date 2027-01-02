// The fixed options of a figure (the column opts of goalsNT, SQLServer goals-nt.js): settings of the game (⚙) by name, that
// hold when that figure is played in the place of the general ones: {"print":"front.top~TEXT","hints":0}.
// They are chosen in /admin (app/figure-options.ts) and, the print, in build.html. Tested in tests/level-options.test.mjs.
import type { SettingValue } from "./profiles.js";

export type LevelOptions = Record<string, SettingValue>;
/** Settings that are not of one figure: which figures the menu shows, where they are read from, the keys. */
const GENERAL = ["sources", "tagsOff", "tagsOut", "tagTabs", "keys", "reset"];
export const canBeFixed = (key: string): boolean => !GENERAL.includes(key);

/** The options written in opts; anything else counts as none. */
export function readOpts(opts: unknown): LevelOptions {
  try {
    const o: unknown = typeof opts === "string" ? JSON.parse(opts) : opts;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    return Object.fromEntries(Object.entries(o).filter(([, v]) => ["string", "number", "boolean"].includes(typeof v)));
  } catch { return {}; }
}

/** The options of the figure on the settings of the game: what each one was before is kept, to give it back. */
export class FixedOptions {
  private before = new Map<string, SettingValue>();
  /** get, set: a setting of the game now. */
  constructor(private get: (key: string) => SettingValue | undefined, private set: (key: string, value: SettingValue) => void) {}

  has(key: string): boolean { return this.before.has(key); }
  get keys(): string[] { return [...this.before.keys()]; }
  /** The value that holds now. */
  value(key: string): SettingValue | undefined { return this.get(key); }
  /** The value for all the figures: the player's or the profile's. */
  general(key: string): SettingValue | undefined { return this.has(key) ? this.before.get(key) : this.get(key); }

  /** Fixes a setting; false when the game has none of this name and type. */
  fix(key: string, value: SettingValue): boolean {
    const now = this.get(key);
    if (now === undefined || typeof now !== typeof value || !canBeFixed(key)) return false;
    if (!this.has(key)) this.before.set(key, now);
    this.set(key, value);
    return true;
  }
  /** Back to the general value. */
  free(key: string) {
    if (!this.has(key)) return;
    this.set(key, this.before.get(key)!);
    this.before.delete(key);
  }
  /** Runs a change of the general settings (another profile, «Ripristina»): the fixed ones stay. */
  under(change: () => void) {
    const fixed = this.keys.map((k): [string, SettingValue] => [k, this.get(k)!]);
    for (const [k] of fixed) this.free(k);
    change();
    for (const [k, v] of fixed) this.fix(k, v);
  }
}
