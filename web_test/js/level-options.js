/** Settings that are not of one figure: which figures the menu shows, where they are read from, the keys. */
const GENERAL = ["sources", "tagsOff", "tagsOut", "tagTabs", "keys", "reset"];
export const canBeFixed = (key) => !GENERAL.includes(key);
/** The options written in opts; anything else counts as none. */
export function readOpts(opts) {
    try {
        const o = typeof opts === "string" ? JSON.parse(opts) : opts;
        if (!o || typeof o !== "object" || Array.isArray(o))
            return {};
        return Object.fromEntries(Object.entries(o).filter(([, v]) => ["string", "number", "boolean"].includes(typeof v)));
    }
    catch {
        return {};
    }
}
/** The options of the figure on the settings of the game: what each one was before is kept, to give it back. */
export class FixedOptions {
    get;
    set;
    before = new Map();
    /** get, set: a setting of the game now. */
    constructor(get, set) {
        this.get = get;
        this.set = set;
    }
    has(key) { return this.before.has(key); }
    get keys() { return [...this.before.keys()]; }
    /** The value that holds now. */
    value(key) { return this.get(key); }
    /** The value for all the figures: the player's or the profile's. */
    general(key) { return this.has(key) ? this.before.get(key) : this.get(key); }
    /** Fixes a setting; false when the game has none of this name and type. */
    fix(key, value) {
        const now = this.get(key);
        if (now === undefined || typeof now !== typeof value || !canBeFixed(key))
            return false;
        if (!this.has(key))
            this.before.set(key, now);
        this.set(key, value);
        return true;
    }
    /** Back to the general value. */
    free(key) {
        if (!this.has(key))
            return;
        this.set(key, this.before.get(key));
        this.before.delete(key);
    }
    /** Runs a change of the general settings (another profile, «Ripristina»): the fixed ones stay. */
    under(change) {
        const fixed = this.keys.map((k) => [k, this.get(k)]);
        for (const [k] of fixed)
            this.free(k);
        change();
        for (const [k, v] of fixed)
            this.fix(k, v);
    }
}
