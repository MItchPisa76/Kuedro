// The keys of the game, without the page (tested in tests/keys.test.mjs): what can be done with the keyboard, the key of
// each thing, and the setting `keys` of ⚙ that holds the ones the player changed («left=a,hint=Space»).
// A new command: its line in ACTIONS and what it does in DO of app/keyboard.ts; its row in ⚙ comes by itself.
// A key is written as the browser calls it (KeyboardEvent.key): a letter in lower case, Space for the space bar.
import { msg } from "./i18n.js?v=b9f48ae0b9";
const MOVES = {
    left: { name: msg("Sinistra"), key: "ArrowLeft" },
    right: { name: msg("Destra"), key: "ArrowRight" },
    up: { name: msg("Su"), key: "ArrowUp" },
    down: { name: msg("Giù"), key: "ArrowDown" },
    away: { name: msg("Lontano"), key: "PageUp" },
    near: { name: msg("Vicino"), key: "PageDown" },
};
const TURNS = {
    spinL: { name: msg("Gira a sinistra"), key: "q" },
    spinR: { name: msg("Gira a destra"), key: "e" },
    tiltUp: { name: msg("Inclina su"), key: "r" },
    tiltDown: { name: msg("Inclina giù"), key: "f" },
    turnL: { name: msg("Volta a sinistra"), key: "a" },
    turnR: { name: msg("Volta a destra"), key: "d" },
};
const OTHERS = {
    toTray: { name: msg("Rimetti nel vassoio"), key: "Backspace" },
    done: { name: msg("Fatto"), key: "", always: "Esc" },
    hint: { name: msg("Suggerimento"), key: "h" },
    undo: { name: msg("Annulla l'ultima mossa"), key: "", always: "Ctrl+Z" },
    swap: { name: msg("SketchUp: passa da spostare a ruotare"), key: "Space" },
};
export const ACTIONS = { ...MOVES, ...TURNS, ...OTHERS };
const IDS = Object.keys(ACTIONS);
/** The commands as ⚙ lists them. */
export const GROUPS = [
    { title: msg("MUOVI"), ids: Object.keys(MOVES) },
    { title: msg("RUOTA"), ids: Object.keys(TURNS) },
    { title: msg("ALTRO"), ids: Object.keys(OTHERS) },
];
/** Keys that cannot be given: the game's own (Esc), the ones that move through the page, the browser's. */
const RESERVED = /^(Escape|Tab|Enter|ContextMenu|F\d+|Dead|Process|Unidentified|Compose)$/;
/** Keys that do nothing alone: while choosing, the next one is waited for. */
const MODIFIERS = /^(Shift|Control|Alt|AltGraph|Meta|OS|Fn|FnLock|CapsLock|NumLock|ScrollLock)$/;
export const isModifier = (key) => MODIFIERS.test(key);
/** Whether a key can be given to a command. */
export const canBeKey = (key) => ([...key].length === 1 ? key.trim() !== "" : /^[A-Z]\w{1,30}$/.test(key)) && !RESERVED.test(key) && !isModifier(key);
/** The key of an event; on a keyboard that does not write Latin letters (Korean, Chinese, Greek…) the letter in that place. */
export function keyOf(e) {
    if (e.key === " ")
        return "Space";
    const place = /^Key([A-Z])$/.exec(e.code)?.[1];
    if (place && (e.key === "Process" || /^[^\p{Script=Latin}\p{P}\p{S}\p{N}]$/u.test(e.key)))
        return place.toLowerCase();
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}
export const defaultKeys = () => Object.fromEntries(IDS.map((id) => [id, ACTIONS[id].key]));
const ownerOf = (keys, key) => (key ? IDS.find((id) => keys[id] === key) : undefined);
/** The keys of the setting `keys`. What is not a command or a key is left out (anyone can write an address); a key is of one command only. */
export function readKeys(code) {
    const chosen = {}, taken = new Set();
    for (const part of code.split(",")) {
        const at = part.indexOf("="), id = part.slice(0, at);
        if (at < 1 || !Object.hasOwn(ACTIONS, id) || id in chosen)
            continue;
        let key = part.slice(at + 1);
        try {
            key = decodeURIComponent(key);
        }
        catch { /* as it is written */ }
        if (key.length === 1)
            key = key.toLowerCase();
        if (key && (!canBeKey(key) || taken.has(key)))
            continue;
        chosen[id] = key;
        if (key)
            taken.add(key);
    }
    const keys = defaultKeys();
    for (const id of IDS)
        keys[id] = chosen[id] ?? (taken.has(keys[id]) ? "" : keys[id]);
    return keys;
}
/** The setting `keys`: only what is not as at the start. */
export const writeKeys = (keys) => IDS.filter((id) => keys[id] !== ACTIONS[id].key).map((id) => `${id}=${encodeURIComponent(keys[id])}`).join(",");
/** Gives a key to a command. If it was of another one, the two swap their keys: `other` says which. */
export function giveKey(keys, id, key) {
    const other = ownerOf(keys, key);
    if (!other || other === id)
        return { keys: { ...keys, [id]: key } };
    return { keys: { ...keys, [other]: keys[id], [id]: key }, other };
}
/** The command of a key pressed. With Ctrl or Cmd it is a shortcut of the browser, not a command. */
export const actionOf = (keys, e) => e.ctrlKey || e.metaKey ? undefined : ownerOf(keys, keyOf(e));
const NAMES = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Space: msg("Barra spaziatrice"), PageUp: msg("PagSu"), PageDown: msg("PagGiù"), Backspace: msg("Backspace"), Delete: msg("Canc") };
/** A key as the player reads it; whoever shows it calls `t` on it. */
export const keyName = (key) => NAMES[key] ?? (key.length === 1 && key.toUpperCase().length === 1 ? key.toUpperCase() : key);
