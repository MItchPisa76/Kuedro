// The texts in the language of the player. The Italian text is the key: it stays where it is used, in the code (`t("…")`) and in
// index.html (`translatePage`); each other language has a file in lang/ with its translation of every one. A text missing there
// stays in Italian, and tests/i18n.test.mjs says which. The other pages (build.html, viewer.html…) never call `loadLanguage`:
// the modules they share with the game speak Italian there.
import { LANGUAGES } from "./languages.js?v=e06e55ac1d";
let language = LANGUAGES[0];
let words = {};
/** The language asked for, or the first of the browser's that there is; none of them: English. */
export function pickLanguage(asked, browser) {
    const find = (id) => LANGUAGES.find((l) => l.id === id?.toLowerCase().split("-")[0]);
    for (const id of [...asked, ...browser, "en"]) {
        const l = find(id);
        if (l)
            return l;
    }
    return LANGUAGES[0];
}
/** Its words, for every text asked from now on. Not loaded: the game goes on in Italian. */
export async function loadLanguage(wanted) {
    try {
        words = wanted.words ? (await import(wanted.words().href)).default : {};
        language = wanted;
    }
    catch (e) {
        console.warn("Language not loaded: " + wanted.id, e);
    }
}
export const currentLanguage = () => language;
/** For numbers and dates. */
export const locale = () => language.locale;
/** The text in the language of the player, with its {names} filled in. */
export const t = (text, values = {}) => (words[text] ?? text).replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
/** Marks a text of a table made before the language is known: whoever shows it calls `t` on it. */
export const msg = (text) => text;
const ATTRIBUTES = ["title", "aria-label", "placeholder", "alt"];
/** Translates what is written in the page, but for the elements with translate="no". */
export function translatePage(root) {
    if (root.matches('[translate="no"], script, style'))
        return;
    for (const name of ATTRIBUTES) {
        const text = root.getAttribute(name);
        if (text)
            root.setAttribute(name, t(text));
    }
    for (const node of root.childNodes) {
        if (node instanceof Element)
            translatePage(node);
        else if (node instanceof Text && node.data.trim())
            node.data = node.data.replace(/\S(?:.*\S)?/s, (text) => t(text));
    }
}
