// The language of the game: chosen from the menu with the flag at the top right (#langBtn), or with ?lang=; otherwise the browser's.
// The page waits here for its words, so every module with a text imports `t` from here, not from ../i18n.js.
import { $, find } from "../dom.js?v=a4d9031952";
import { currentLanguage, loadLanguage, pickLanguage, translatePage } from "../i18n.js?v=a4d9031952";
import { LANGUAGES } from "../languages.js?v=a4d9031952";
export { locale, msg, t } from "../i18n.js?v=a4d9031952";
const KEY = "kuedro.lang"; // apart from the settings: it is the player's, whatever the profile
const kept = () => { try {
    return localStorage.getItem(KEY);
}
catch {
    return null;
} };
await loadLanguage(pickLanguage([new URLSearchParams(location.search).get("lang"), kept()], navigator.languages));
document.documentElement.lang = currentLanguage().locale;
translatePage(document.documentElement);
/** The page again in another language: the pieces are kept by session.ts, and an open «Soluzione da giocare» opens again. */
function choose({ id }) {
    if (id === currentLanguage().id) {
        showMenu(false);
        return;
    }
    const q = new URLSearchParams(location.search);
    try {
        localStorage.setItem(KEY, id);
        q.delete("lang");
    }
    catch {
        q.set("lang", id);
    } // nothing is kept here: the address holds it
    try {
        if (!$("previewPanel").classList.contains("hidden"))
            sessionStorage.setItem("kuedro.menu", "1");
    }
    catch { /* it stays closed */ }
    q.delete("fresh"); // the game going on goes on
    const url = new URL(location.href);
    url.search = q.toString();
    if (url.href === location.href)
        location.reload();
    else
        location.replace(url);
}
const button = $("langBtn"), list = $("langList");
function showMenu(open) {
    list.classList.toggle("hidden", !open);
    button.setAttribute("aria-expanded", String(open));
}
const flagOf = (l) => Object.assign(document.createElement("img"), { src: l.flag, alt: "" });
button.append(flagOf(currentLanguage()));
list.append(...LANGUAGES.map((l) => {
    const b = document.createElement("button"), on = l === currentLanguage();
    b.className = "lang__item" + (on ? " lang__item--on" : "");
    b.lang = l.locale;
    b.dataset.lang = l.id;
    b.setAttribute("role", "menuitemradio");
    b.setAttribute("aria-checked", String(on));
    b.append(flagOf(l), l.name);
    b.addEventListener("click", () => choose(l));
    return b;
}));
button.addEventListener("click", () => {
    showMenu(list.classList.contains("hidden"));
    if (!list.classList.contains("hidden"))
        find(list, ".lang__item--on").focus({ preventScroll: true });
});
// a click elsewhere closes it; the keys are for it (Esc, the arrows), not for the game
window.addEventListener("pointerdown", (e) => { if (!(e.target instanceof Element && e.target.closest("#lang")))
    showMenu(false); }, true);
$("lang").addEventListener("keydown", (e) => {
    if (list.classList.contains("hidden"))
        return;
    e.stopPropagation();
    const items = [...list.children], step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
        items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
        e.preventDefault();
    }
    else if (e.key === "Escape") {
        showMenu(false);
        button.focus();
    }
});
