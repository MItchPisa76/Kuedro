// The page «Privacy e cookie» (privacy.html): what the game keeps and why, in the language of the player, and the button that deletes it.
// What it says is in privacy/: facts.ts (who, what is kept, the links) and a file for each language.
import { $ } from "./dom.js?v=2f57deebea";
import { answerStats, statsId, statsOn, stopStats } from "./analytics.js?v=2f57deebea";
import { pickLanguage } from "./i18n.js?v=2f57deebea";
import { LANGUAGES } from "./languages.js?v=2f57deebea";
import { GROUPS, LINKS, PREFIX, UPDATED } from "./privacy/facts.js?v=2f57deebea";
import { TEXTS, piecesOf } from "./privacy/texts.js?v=2f57deebea";
const params = new URLSearchParams(location.search);
const kept = () => { try {
    return localStorage.getItem("kuedro.lang");
}
catch {
    return null;
} };
const language = pickLanguage([params.get("lang"), kept()], navigator.languages);
const words = TEXTS[language.id];
function el(tag, ...content) {
    const e = document.createElement(tag);
    e.append(...content);
    return e;
}
const line = (text) => el("p", ...piecesOf(text).map((part) => (typeof part === "string" ? part : Object.assign(el("a", part.text), { href: LINKS[part.link] }))));
const part = ({ title, lines }, ...more) => el("section", el("h2", title), ...lines.map(line), ...more);
function table() {
    const { head, rows } = words.browser;
    const cell = (text, label) => { const td = el("td", text); td.dataset.label = label; return td; };
    return el("table", el("thead", el("tr", ...[head.what, head.why, head.until].map((text) => Object.assign(el("th", text), { scope: "col" })))), el("tbody", ...GROUPS.map((g) => el("tr", Object.assign(el("th", rows[g].what), { scope: "row" }), cell(rows[g].why, head.why), cell(rows[g].until, head.until)))));
}
/** Everything of the game, and nothing of the other sites at this address. */
function deleteKept() {
    if (statsId)
        stopStats(); // Google's cookies; the answer goes with the rest
    for (const from of ["localStorage", "sessionStorage"])
        try {
            for (const key of Object.keys(window[from]))
                if (key.startsWith(PREFIX))
                    window[from].removeItem(key);
        }
        catch { /* blocked: nothing is kept there */ }
}
/** The button asks once more before it deletes. */
function clearBox() {
    const { ask, warn, yes, no, done } = words.clear;
    const first = el("button", ask), sure = el("button", yes), not = el("button", no), note = el("p"), box = el("div", first, note);
    box.id = "clear";
    box.className = "choice";
    first.id = "clearAsk";
    sure.id = "clearYes";
    not.id = "clearNo";
    note.setAttribute("role", "status");
    const back = (text) => { note.textContent = text; box.replaceChildren(first, note); first.focus(); };
    first.addEventListener("click", () => { note.textContent = warn; box.replaceChildren(note, sure, not); not.focus(); });
    not.addEventListener("click", () => back(""));
    sure.addEventListener("click", () => { deleteKept(); document.getElementById("stats")?.replaceWith(statsBox()); back(done); });
    return box;
}
/** The answer about the statistics, to be changed when one likes. */
function statsBox() {
    const { yes, no, accept, refuse } = words.stats;
    const note = el("p"), ok = el("button", accept), not = el("button", refuse), box = el("div", note, not, ok);
    box.id = "stats";
    box.className = "choice";
    ok.id = "statsYes";
    not.id = "statsNo";
    note.setAttribute("role", "status");
    const show = () => { note.textContent = statsOn() ? yes : no; };
    ok.addEventListener("click", () => { answerStats("yes"); show(); });
    not.addEventListener("click", () => { answerStats("no"); show(); });
    show();
    return box;
}
// nothing about the statistics where there are none
const short = statsId ? { ...words.short, lines: [words.stats.short, ...words.short.lines.slice(1)] } : words.short;
const stats = statsId ? [part(words.stats, statsBox())] : [];
document.documentElement.lang = language.locale;
document.title = `Kuedro — ${words.title}`;
$("title").textContent = words.title;
$("updated").textContent = words.updated.replace("{date}", new Date(UPDATED + "T12:00:00").toLocaleDateString(language.locale, { dateStyle: "long" }));
$("text").append(part(short), part(words.controller), part(words.browser, table(), clearBox()), ...stats, ...words.parts.map((p) => part(p)));
// back to the page one comes from, as it was; opened by itself: to the game
const back = $("back");
back.textContent = "← " + words.back;
if (document.referrer.startsWith(location.origin + "/") && document.referrer.split("?")[0] !== location.href.split("?")[0])
    back.href = document.referrer;
const pick = $("language");
pick.setAttribute("aria-label", words.language);
pick.append(...LANGUAGES.map((l) => new Option(l.name, l.id, false, l === language)));
// in the address, not kept: the language of the game is chosen in the game
pick.addEventListener("change", () => { params.set("lang", pick.value); location.replace("?" + params); });
