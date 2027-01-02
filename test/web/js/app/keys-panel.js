// «Tastiera» in ⚙: the key of each command (../keys.ts), changed by pressing the new one. Also what on the screen names a
// key: the titles of the buttons, the instructions. The keys at work are in keyboard.ts. Loaded before the modules that look for the rows of ⚙.
import { $, find } from "../dom.js?v=65ec401e59";
import { ACTIONS, GROUPS, canBeKey, giveKey, isModifier, keyName, keyOf, readKeys, writeKeys } from "../keys.js?v=65ec401e59";
import { t } from "./language.js?v=65ec401e59";
import { saveSettings, settings } from "./settings.js?v=65ec401e59";
/** The keys of now. */
export let keys = readKeys(settings.keys);
/** The buttons of the game that do the same as a key: their title says which. */
const BUTTONS = { toTray: "#toTray", hint: "#hint" };
const buttonOf = (id) => document.querySelector(BUTTONS[id] ?? `[data-move="${id}"], [data-rot="${id}"]`);
const rows = new Map(), list = $("keysList"), note = $("keysNote");
for (const { title, ids } of GROUPS) {
    list.append(Object.assign(document.createElement("h4"), { textContent: t(title) }));
    for (const id of ids) {
        const row = document.createElement("div"), name = document.createElement("span"), button = document.createElement("button");
        row.className = "keyrow";
        name.textContent = t(ACTIONS[id].name);
        button.className = "btn btn--small";
        button.dataset.key = id;
        button.addEventListener("click", () => wait(id));
        row.append(name);
        if (ACTIONS[id].always)
            row.append(Object.assign(document.createElement("kbd"), { textContent: ACTIONS[id].always }));
        row.append(button);
        rows.set(id, button);
        list.append(row);
    }
}
/** Brings the rows, the titles and the instructions up to date with the settings. */
export function showKeys() {
    keys = readKeys(settings.keys);
    for (const [id, button] of rows) {
        const key = t(keyName(keys[id])), name = t(ACTIONS[id].name);
        button.textContent = waiting === id ? t("Premi un tasto…") : key || "—";
        button.classList.toggle("btn--on", waiting === id);
        button.setAttribute("aria-label", `${name}: ${button.textContent}`);
        const onScreen = ACTIONS[id].always ? null : buttonOf(id);
        if (onScreen)
            onScreen.title = key ? `${name} (${key})` : name;
    }
    $("keysReset").classList.toggle("hidden", !writeKeys(keys));
    const swap = $("swapKey");
    swap.textContent = t(keyName(keys.swap));
    find(document, ".gesturehelp__swap").classList.toggle("hidden", !keys.swap);
}
function save(now) {
    settings.keys = writeKeys(now);
    saveSettings();
    showKeys();
}
// ---- choosing: the next key pressed is for the command, not for the game or the menu
let waiting = null;
function wait(id, says = "") {
    waiting = id;
    note.textContent = says || (id ? t("Premi il tasto che vuoi, Esc per lasciare quello di prima.") : "");
    if (id)
        rows.get(id).focus(); // some browsers do not focus a button that is clicked
    showKeys();
}
window.addEventListener("keydown", (e) => {
    if (!waiting)
        return;
    const id = waiting, key = keyOf(e);
    if (key === "Tab") {
        wait(null);
        return;
    } // on to the next button
    e.stopImmediatePropagation();
    if (e.ctrlKey || e.metaKey || isModifier(key))
        return; // a shortcut of the browser
    e.preventDefault();
    if (e.repeat)
        return; // the Enter that pressed the button, still down
    if (key === "Escape") {
        wait(null);
        return;
    }
    if (!canBeKey(key)) {
        wait(id, t("Questo tasto non si può usare: premine un altro."));
        return;
    }
    const { keys: now, other } = giveKey(keys, id, key), values = { key: t(keyName(key)), name: other ? t(ACTIONS[other].name) : "", old: t(keyName(keys[id])) };
    wait(null, !other ? "" : values.old ? t("«{key}» era di «{name}», che ora ha «{old}».", values) : t("«{key}» era di «{name}», che ora è senza tasto.", values));
    save(now);
    // the space bar presses the button when it comes up: not this time
    window.addEventListener("keyup", (up) => up.preventDefault(), { capture: true, once: true });
}, true);
// a press elsewhere, or another window: as before
window.addEventListener("pointerdown", (e) => { if (waiting && e.target !== rows.get(waiting))
    wait(null); }, true);
window.addEventListener("blur", () => { if (waiting)
    wait(null); });
$("keysReset").addEventListener("click", () => { wait(null); save(readKeys("")); });
