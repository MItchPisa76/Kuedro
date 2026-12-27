import { $, find, kids } from "../dom.js?v=14d9f0b4b8";
import { LOGO_GOLD, colorHex, logoColor, parseColor, setLogoColor } from "../material.js?v=14d9f0b4b8";
import { WHITE, lightColor } from "../light.js?v=14d9f0b4b8";
import { modeChoices } from "../visitor.js?v=14d9f0b4b8";
import { cat } from "../visitors/cat/index.js?v=14d9f0b4b8";
import { createPrintBox } from "../print-box.js?v=14d9f0b4b8";
import { LOOK, rgb } from "./looks.js?v=14d9f0b4b8";
import { BASE_SETTINGS, HINT, fixed, saveSettings, settings } from "./settings.js?v=14d9f0b4b8";
import { toast } from "./ui.js?v=14d9f0b4b8";
import { key, renderer, scene, selLight, spot } from "./scene.js?v=14d9f0b4b8";
import { applyBevel } from "./piece-look.js?v=14d9f0b4b8";
import { applyFacePrint } from "./figure-print.js?v=14d9f0b4b8";
import { views } from "./views.js?v=14d9f0b4b8";
import { setLight } from "./thumbs.js?v=14d9f0b4b8";
import { setJollyPanel } from "./selection.js?v=14d9f0b4b8";
import { setGoalPanel, showGoalTags, showSourceSetting, showTagSetting, updateTags } from "./goal-menu.js?v=14d9f0b4b8";
import { buildPreview, updateSearchDone } from "./challenge.js?v=14d9f0b4b8";
import { state } from "./state.js?v=14d9f0b4b8";
import { later, provide } from "./links.js?v=14d9f0b4b8";
export function setSettingsPanel(open) {
    if (open) {
        setGoalPanel(false);
        setJollyPanel(false);
        later.setPhotoPanel(false);
        $("previewPanel").classList.add("hidden");
    }
    $("settingsPanel").classList.toggle("hidden", !open);
    find(document, ".cambar").classList.toggle("hidden", open);
}
$("settingsBtn").addEventListener("click", () => setSettingsPanel($("settingsPanel").classList.contains("hidden")));
$("settingsClose").addEventListener("click", () => setSettingsPanel(false));
export function applyShadows() {
    const on = settings.shadows;
    renderer.shadowMap.enabled = on;
    if (key)
        key.castShadow = on;
    spot.castShadow = on && !!LOOK.spotShadow;
    const floor = scene.getObjectByName("shadowFloor");
    if (floor)
        floor.visible = on;
    scene.traverse((o) => { const mat = o.material; if (mat)
        for (const m of [].concat(mat))
            m.needsUpdate = true; });
}
function applyBackground() {
    renderer.setClearColor(rgb(parseColor(settings.bg) ?? LOOK.background), 1);
    $("bgPick").value = settings.bg || colorHex(LOOK.background);
    $("bgDefault").classList.toggle("btn--on", !settings.bg);
    const now = $("bgPick").value.toLowerCase();
    for (const b of kids($("bgSwatches")))
        b.classList.toggle("swatch--on", !!settings.bg && b.dataset.bg === now);
    document.body.style.background = $("bgPick").value; // the page behind the canvas too
}
function applyLight() {
    setLight(settings.light, settings.lightColor);
    selLight.color.set(settings.lightColor);
    $("lightPick").value = settings.lightColor;
    $("lightDefault").classList.toggle("btn--on", settings.lightColor === WHITE);
}
function applyLogo() {
    setLogoColor(settings.logoColor);
    $("logoPick").value = settings.logoColor;
    $("logoDefault").classList.toggle("btn--on", settings.logoColor === LOGO_GOLD);
}
function applyHints() {
    $("hint").classList.toggle("hidden", settings.hints === HINT.none);
    for (const b of kids($("setHints")))
        b.classList.toggle("btn--on", Number(b.dataset.level) === settings.hints);
    if (settings.hints === HINT.none)
        later.clearHint();
}
export function showSettings() {
    document.body.classList.toggle("nohelp", !settings.help);
    for (const [id, k] of TOGGLES) {
        $(id).textContent = settings[k] ? "Sì" : "No";
        $(id).classList.toggle("btn--on", settings[k]);
    }
    for (const [id, k] of SPEED_SLIDERS) {
        $(id).value = String(settings[k]);
        $(id + "Out").textContent = Number(settings[k]).toLocaleString("it-IT") + "×";
    }
    for (const [id, k] of [...GAP_SLIDERS, ...BEVEL_SLIDERS, ...LIGHT_SLIDERS]) {
        $(id).value = String(settings[k]);
        $(id + "Out").textContent = settings[k] + "%";
    }
    for (const [id, k] of SECOND_SLIDERS) {
        $(id).value = String(settings[k]);
        $(id + "Out").textContent = settings[k] + " s";
    }
    for (const [id, k] of CHOICE_SEGS)
        for (const b of kids($(id)))
            b.classList.toggle("btn--on", b.dataset.v === settings[k]);
    showSourceSetting();
    showTagSetting();
    showGoalTags();
    updateTags();
    applyBevel();
    applyFacePrint();
    later.applyScreen();
    later.showOverlap();
    applyBackground();
    applyLight();
    applyLogo();
    applyHints();
}
// a button for each mode of the cat
$("setCatMode").append(...modeChoices(cat).map(({ id, label, title }) => Object.assign(document.createElement("button"), { className: "btn btn--small", textContent: label, title })));
kids($("setCatMode")).forEach((b, i) => { b.dataset.v = modeChoices(cat)[i].id; });
// the rows of ⚙: element id and the setting it shows
const CHOICE_SEGS = [["setZoomBtns", "zoomBtns"], ["setEmptyCells", "emptyCells"], ["setCatMode", "catMode"]];
const BEVEL_SLIDERS = [["setBevel", "bevel"], ["setBevelFixed", "bevelFixed"]];
const GAP_SLIDERS = [["setGapStart", "gapStart"], ["setGapMove", "gapMove"], ["setGapFixed", "gapFixed"]];
const LIGHT_SLIDERS = [["setLight", "light"]];
const SECOND_SLIDERS = [["setCatAfter", "catAfter"]];
const SPEED_SLIDERS = [["setSens", "sens"], ["setViewSpeed", "viewSpeed"]];
const TOGGLES = [["setShadows", "shadows"], ["setHelp", "help"], ["setZones", "zones"], ["setArrows", "arrows"], ["setOutToTray", "outToTray"], ["setSkipTurns", "skipTurns"], ["setClickOut", "clickOut"], ["setZonesOne", "zonesOne"], ["setSelFrame", "selFrame"], ["setShowOverlap", "showOverlap"], ["setFreeOnDrop", "freeOnDrop"], ["setReactions", "reactions"], ["setCat", "cat"], ["setCatPermanent", "catPermanent"], ["setSolCount", "solCount"], ["setSolLocal", "solLocal"], ["setSearchDone", "searchDone"], ["setBevelRound", "bevelRound"], ["setFacePrint", "facePrint"], ["setTagTabs", "tagTabs"], ["setProgress", "progress"]];
for (const [id, k] of TOGGLES)
    $(id).addEventListener("click", () => {
        settings[k] = !settings[k];
        saveSettings();
        if (k === "shadows")
            applyShadows();
        if (k === "solCount" || k === "solLocal") {
            state.countKey = "";
            later.countSolutions();
        }
        if (k === "searchDone")
            updateSearchDone();
        if (k === "facePrint")
            buildPreview();
        showSettings();
    });
for (const [id, k] of GAP_SLIDERS)
    $(id).addEventListener("input", () => {
        settings[k] = Number($(id).value);
        saveSettings();
        showSettings();
        for (const v of views)
            v.rebuild(); // the tray's pictures too
        buildPreview();
    });
for (const [id, k] of [...BEVEL_SLIDERS, ...LIGHT_SLIDERS, ...SPEED_SLIDERS, ...SECOND_SLIDERS])
    $(id).addEventListener("input", () => { settings[k] = Number($(id).value); saveSettings(); showSettings(); });
// some browsers send "input" while picking, others only "change" when the picker closes
for (const ev of ["input", "change"])
    $("bgPick").addEventListener(ev, () => { settings.bg = $("bgPick").value; saveSettings(); applyBackground(); });
for (const b of kids($("bgSwatches")))
    b.addEventListener("click", () => { settings.bg = b.dataset.bg ?? ""; saveSettings(); applyBackground(); });
$("bgDefault").addEventListener("click", () => { settings.bg = ""; saveSettings(); applyBackground(); });
for (const ev of ["input", "change"])
    $("lightPick").addEventListener(ev, () => { settings.lightColor = lightColor($("lightPick").value); saveSettings(); applyLight(); });
$("lightDefault").addEventListener("click", () => { settings.lightColor = WHITE; saveSettings(); applyLight(); });
for (const ev of ["input", "change"])
    $("logoPick").addEventListener(ev, () => { settings.logoColor = logoColor($("logoPick").value); saveSettings(); applyLogo(); });
export const printBox = createPrintBox({ sides: "setPrintSides", what: "setPrintWhat", text: "setPrintText", button: "btn btn--small", on: "btn--on" }, () => { settings.print = printBox.code(); saveSettings(); applyFacePrint(); });
$("logoDefault").addEventListener("click", () => { settings.logoColor = LOGO_GOLD; saveSettings(); applyLogo(); });
for (const [id, k] of CHOICE_SEGS)
    for (const b of kids($(id)))
        b.addEventListener("click", () => { settings[k] = b.dataset.v ?? ""; saveSettings(); showSettings(); });
for (const b of kids($("setHints")))
    b.addEventListener("click", () => { settings.hints = Number(b.dataset.level); saveSettings(); showSettings(); });
$("setReset").addEventListener("click", () => {
    if (state.admin) {
        state.admin.reset();
        return;
    }
    fixed.under(() => Object.assign(settings, BASE_SETTINGS));
    saveSettings();
    applyShadows();
    later.countSolutions();
    showSettings();
    toast("Impostazioni ripristinate.");
});
provide({ printBox, showSettings });
