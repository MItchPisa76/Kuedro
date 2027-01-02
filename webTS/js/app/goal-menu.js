// The menu of the figures: cards, tags, tables, counts.
import { SolutionCounts } from "../solution-counts.js?v=c40791fb63";
import { createSolutionsDb } from "../solutions-db.js?v=c40791fb63";
import { inDatabase } from "../game.js?v=c40791fb63";
import { $, find } from "../dom.js?v=c40791fb63";
import { keptTags, loadTags, readTagList, shownTags, tagMenu, tagsOf, toggleTag } from "../tags.js?v=c40791fb63";
import { loadSearches, stateText, tableStates, unityCount } from "../search-coverage.js?v=c40791fb63";
import { shapeCodeOf } from "../figures.js?v=c40791fb63";
import { ORIGINS, SOURCES, SOURCE_NAMES, createdGoals, originsOf, shownGoals, toggleSource } from "../goal-sources.js?v=c40791fb63";
import { locale, t } from "./language.js?v=c40791fb63";
import { ADMIN, saveSettings, settings, store } from "./settings.js?v=c40791fb63";
import { goal, goalLabel, goals, linkedGoal, sourcesOn, unityGoals } from "./current-game.js?v=c40791fb63";
import { onTap, ui } from "./ui.js?v=c40791fb63";
import { goalThumb, goalThumbs } from "./thumbs.js?v=c40791fb63";
import { select } from "./selection.js?v=c40791fb63";
import { showDifficulty } from "./difficulty-badges.js?v=c40791fb63";
import { inBase } from "../distribution/offers.js?v=c40791fb63";
import { offers } from "./distribution.js?v=c40791fb63";
import { bundleNote, isLockedGoal, openBundle } from "./bundles.js?v=c40791fb63";
import { later, provide } from "./links.js?v=c40791fb63";
// target figure picker: a new figure reloads the page with ?goal=
export const fmt = (n) => n.toLocaleString(locale());
export const counts = new SolutionCounts(createSolutionsDb(() => sourcesOn().includes("goalsNT")), store);
/** The number on the card of a figure, or who made it. */
function showCardCount(el, gl) {
    const { total: known, origin } = counts.known(gl), locked = isLockedGoal(gl), total = locked ? 0 : known;
    find(el, ".card__info b").textContent = total ? fmt(total) : "";
    find(el, ".card__info small").textContent = total ? (origin === "database" ? t("nel database") : total === 1 ? t("soluzione") : t("soluzioni"))
        : gl.bundle || gl.custom ? (gl.bundle ? bundleNote(gl) : gl.shared ? t("dei giocatori") : t("creata da te")) : "";
    el.classList.toggle("card--locked", locked);
}
const goalCard = (gl, i) => {
    const el = document.createElement("div");
    el.className = "card card--goal" + (gl === goal ? " card--selected" : "");
    el.innerHTML = `<span class="card__top"><span class="card__difficulty hidden"><i></i><i></i><i></i><i></i><b></b></span><span class="card__info"><b></b><small></small></span></span><span class="card__tables"></span><span class="card__label"></span>`;
    find(el, ".card__label").textContent = goalLabel(gl);
    showCardCount(el, gl);
    onTap(el, () => {
        if (isLockedGoal(gl)) {
            openBundle(gl).then((open) => { if (open)
                showTotals(); });
            return;
        }
        if (gl === goal) {
            later.setPreview(true);
            return;
        } // the figure already loaded: straight to its solution
        later.figurePicked();
        store.set("kuedro.goal", gl.name);
        try {
            sessionStorage.setItem("kuedro.menu", "1");
        }
        catch { }
        const q = new URLSearchParams(location.search);
        q.set("goal", gl.name);
        if (gl.custom)
            q.set("title", goalLabel(gl)); // one of the server's is not kept here: the address holds it
        else
            q.delete("title");
        q.delete("print"); // it was of the figure left
        location.search = q.toString();
    });
    ui.goalGrid.appendChild(el);
    return { el, index: i };
};
export const goalCards = goals.map(goalCard);
// the tags of the figures (tags.ts): which figures the menu shows, all together or in tabs
let tagBook = keptTags();
let tagsAsked = false;
/** Asked to the server only when they matter: with the settings of the start every figure shows, in one grid. */
export async function updateTags() {
    if (tagsAsked || !(ADMIN || settings.tagsOff || settings.tagsOut || settings.tagTabs))
        return;
    tagsAsked = true;
    tagBook = (await loadTags()) ?? tagBook;
    showGoalTags();
    showTagSetting();
}
let searches = null; // null: not asked yet
const unityByCode = new Map(unityGoals.filter(inDatabase).map((g) => [shapeCodeOf(g), g]));
let origins = []; // the table of each card, once the menu has opened
/** On each card the tables with solutions of its figure: how many, and a colour that says whether they are all there (style.css, data-coverage). */
function showTables() {
    origins.forEach((origin, i) => {
        const gl = goals[i], unity = unityByCode.get(shapeCodeOf(gl)), { el } = goalCards[i];
        const states = tableStates(gl, origin, unityCount(unity && counts.known(unity)), searches);
        find(el, ".card__tables").replaceChildren(...states.map((state) => {
            const tag = document.createElement("span");
            tag.className = "card__table";
            tag.dataset.table = state.table;
            tag.dataset.coverage = state.is;
            tag.style.setProperty("--share", `${Math.round((state.share ?? 0) * 100)}%`);
            tag.textContent = stateText(state);
            tag.title = t(ORIGINS[state.table]) + (state.why && ` · ${state.why}`);
            return tag;
        }));
        find(el, ".card__info").classList.toggle("hidden", !isLockedGoal(gl) && states.some(({ total }) => total)); // the same number, said better
    });
}
/** Asked each time the menu opens: the searches go on elsewhere. */
async function updateCoverage() {
    searches = await loadSearches();
    showTables();
}
/** The difficulty on the cards; `settings.difficulty` turns it off. */
export const showDifficulties = () => showDifficulty(goalCards.map(({ el }, i) => ({ el, goal: goals[i] })));
export function showGoalTags() {
    const inMenu = shownGoals(goals, sourcesOn()), listed = goals.filter((_, i) => inMenu[i]);
    const menu = tagMenu(tagBook, listed, { filter: settings, inTabs: settings.tagTabs, asked: [store.get("kuedro.tag"), ...(goal ? tagsOf(tagBook, goal) : [])] });
    const shows = new Set(listed.filter((_, i) => menu.shows[i]));
    origins = originsOf(goals, sourcesOn());
    goalCards.forEach(({ el }, i) => el.classList.toggle("hidden", !shows.has(goals[i])));
    showTables();
    showDifficulties();
    // the figure behind the menu, when the tags leave it out: no challenge on it, unless the address asked for it
    $("chStart").disabled = !linkedGoal && !!goal && !shownTags(tagBook, goal, settings).length;
    $("goalNone").classList.toggle("hidden", menu.shows.includes(true));
    $("goalTabs").classList.toggle("hidden", !menu.tabs.length);
    $("goalTabs").replaceChildren(...menu.tabs.map((tag) => {
        const b = document.createElement("button");
        b.className = "btn btn--small" + (tag === menu.tab ? " btn--on" : "");
        b.textContent = tag;
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(tag === menu.tab));
        b.addEventListener("click", () => { store.set("kuedro.tag", tag); showGoalTags(); });
        return b;
    }));
}
/** ⚙ «Mostra le figure con il tag» and «Escludi le figure con il tag»: in each a button for every tag. */
export function showTagSetting() {
    const row = (id, key, isOn, onClass) => {
        const list = readTagList(settings[key]);
        $(id).replaceChildren(...tagBook.tags.map((tag) => {
            const b = document.createElement("button"), on = isOn(list.includes(tag));
            b.className = "btn btn--small" + (on ? " " + onClass : "");
            b.textContent = tag;
            b.setAttribute("aria-pressed", String(on));
            b.addEventListener("click", () => { settings[key] = toggleTag(settings[key], tag); saveSettings(); later.showSettings(); });
            return b;
        }));
    };
    row("setTags", "tagsOff", (listed) => !listed, "btn--on");
    row("setTagsOut", "tagsOut", (listed) => listed, "btn--out");
}
/** ⚙ «Leggi figure e soluzioni da»: a button for each table. */
export function showSourceSetting() {
    const on = sourcesOn();
    $("setSources").replaceChildren(...SOURCE_NAMES.map((source) => {
        const b = document.createElement("button");
        b.className = "btn btn--small" + (on.includes(source) ? " btn--on" : "");
        b.textContent = source;
        b.title = t(SOURCES[source]);
        b.setAttribute("aria-pressed", String(on.includes(source)));
        b.addEventListener("click", () => { settings.sources = toggleSource(settings.sources, source); saveSettings(); later.showSettings(); addSharedGoals(); });
        return b;
    }));
}
let createdAsked = false;
/** The figures of goalsNT, if that table is chosen: added to the menu when it opens, once. */
async function addSharedGoals() {
    if (!createdAsked && sourcesOn().includes("goalsNT")) {
        createdAsked = true;
        for (const gl of (await createdGoals()) ?? []) {
            if (!inBase(offers, gl))
                continue; // this copy has its own choice of levels
            goals.push(gl);
            goalThumbs.push(goalThumb(gl));
            goalCards.push(goalCard(gl, goals.length - 1));
        }
    }
    showGoalTags();
    updateTotals();
    updateCoverage();
}
/** The numbers of solutions wherever they show: the cards, the challenge, «Risolto!». */
export function showTotals() {
    goalCards.forEach(({ el }, i) => showCardCount(el, goals[i]));
    showTables();
    later.challengeUi();
    later.solvedInfoUi();
}
/** The numbers of the figures of the tables made like the Unity game's, asked to the database when the menu opens. */
async function updateTotals() {
    if (await counts.countAll([...unityGoals, ...goals.filter((g) => g.source === "goalsNT")]))
        showTotals();
}
/** The tray of pieces, like the board, only once the game starts: hidden under the figure menu and the solution dialog. */
export function syncMenu(open = !ui.goalPanel.classList.contains("hidden") || !$("previewPanel").classList.contains("hidden")) {
    document.body.classList.toggle("menu-open", open);
}
export function setGoalPanel(open) {
    if (open) {
        select(null);
        ui.jollyPanel.classList.add("hidden");
        $("settingsPanel").classList.add("hidden");
        $("photoPanel").classList.add("hidden");
        $("previewPanel").classList.add("hidden");
    }
    ui.goalPanel.classList.toggle("hidden", !open);
    if (open) {
        showGoalTags();
        updateTags();
        addSharedGoals();
        later.showMenuAd();
    }
    syncMenu();
    if (open && typeof later.goalImported === "function")
        later.goalImported();
    find(document, ".cambar").classList.toggle("hidden", open);
}
/** The Kuedro logo (with the version) and the "work in progress" sticker go away while the figure menu or the solution
 *  dialog lies over them: on a short screen they reach the top bar, and showed through their see-through background. */
function syncLogo() {
    for (const [id, coveredClass] of [["brandLogo", "logo--covered"], ["wip", "wip--covered"]]) {
        const el = $(id), r = el.getBoundingClientRect();
        const covered = ["goalPanel", "previewPanel"].some((panel) => {
            const p = $(panel);
            if (p.classList.contains("hidden"))
                return false;
            const q = p.getBoundingClientRect();
            return q.top < r.bottom && q.bottom > r.top && q.left < r.right && q.right > r.left;
        });
        el.classList.toggle(coveredClass, covered);
    }
}
const logoWatch = new ResizeObserver(syncLogo); // also fires when a panel shows or hides
for (const id of ["goalPanel", "previewPanel"])
    logoWatch.observe($(id));
window.addEventListener("resize", syncLogo);
ui.goalName.textContent = goalLabel(goal);
ui.goalBtn.classList.toggle("hidden", goals.length < 2);
ui.goalBtn.addEventListener("click", () => setGoalPanel(ui.goalPanel.classList.contains("hidden")));
$("goalClose").addEventListener("click", () => setGoalPanel(false));
$("goalChosen").textContent = goalLabel(goal);
$("goalPlay").addEventListener("click", () => later.startPlay());
provide({ setGoalPanel });
