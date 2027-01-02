// The panel ⚙: its rows, and what each one changes.
import * as THREE from "../../vendor/three.module.min.js";
import { $, find, kids } from "../dom.js";
import { LOGO_GOLD, colorHex, logoColor, parseColor, setLogoColor } from "../material.js";
import { WHITE, lightColor } from "../light.js";
import { createPrintBox } from "../print-box.js";
import { locale, t } from "./language.js";
import { LOOK, rgb } from "./looks.js";
import { BASE_SETTINGS, HINT, fixed, saveSettings, settings, type SettingKey, type Settings } from "./settings.js";
import { toast } from "./ui.js";
import { key, renderer, scene, selLight, spot } from "./scene.js";
import { applyBevel } from "./piece-look.js";
import { applyFacePrint } from "./figure-print.js";
import { views } from "./views.js";
import { setLight } from "./thumbs.js";
import { setJollyPanel } from "./selection.js";
import { setGoalPanel, showGoalTags, showSourceSetting, showTagSetting, updateTags } from "./goal-menu.js";
import { buildPreview, updateSearchDone } from "./challenge.js";
import { hintLeftUi } from "./hint-limit.js";
import { showPlugins } from "./plugins-panel.js";
import { showKeys } from "./keys-panel.js";
import { state } from "./state.js";
import { later, provide } from "./links.js";

export function setSettingsPanel(open: boolean) {
  if (open) { setGoalPanel(false); setJollyPanel(false); later.setPhotoPanel(false); $("previewPanel").classList.add("hidden"); }
  $("settingsPanel").classList.toggle("hidden", !open);
  find(document, ".cambar").classList.toggle("hidden", open);
}
$<HTMLButtonElement>("settingsBtn").addEventListener("click", () => setSettingsPanel($("settingsPanel").classList.contains("hidden")));
$<HTMLButtonElement>("settingsClose").addEventListener("click", () => setSettingsPanel(false));
export function applyShadows() {
  const on = settings.shadows;
  renderer.shadowMap.enabled = on;
  if (key) key.castShadow = on;
  spot.castShadow = on && !!LOOK.spotShadow;
  const floor = scene.getObjectByName("shadowFloor");
  if (floor) floor.visible = on;
  scene.traverse((o) => { const mat = (o as THREE.Mesh).material; if (mat) for (const m of ([] as THREE.Material[]).concat(mat)) m.needsUpdate = true; });
}
function applyBackground() {
  renderer.setClearColor(rgb(parseColor(settings.bg) ?? LOOK.background), 1);
  $<HTMLInputElement>("bgPick").value = settings.bg || colorHex(LOOK.background);
  $<HTMLButtonElement>("bgDefault").classList.toggle("btn--on", !settings.bg);
  const now = $<HTMLInputElement>("bgPick").value.toLowerCase();
  for (const b of kids($("bgSwatches"))) b.classList.toggle("swatch--on", !!settings.bg && b.dataset.bg === now);
  document.body.style.background = $<HTMLInputElement>("bgPick").value; // the page behind the canvas too
}
function applyLight() {
  setLight(settings.light, settings.lightColor);
  selLight.color.set(settings.lightColor);
  $<HTMLInputElement>("lightPick").value = settings.lightColor;
  $("lightDefault").classList.toggle("btn--on", settings.lightColor === WHITE);
}
function applyLogo() {
  setLogoColor(settings.logoColor);
  $<HTMLInputElement>("logoPick").value = settings.logoColor;
  $("logoDefault").classList.toggle("btn--on", settings.logoColor === LOGO_GOLD);
}
function applyHints() {
  $<HTMLButtonElement>("hint").classList.toggle("hidden", settings.hints === HINT.none);
  for (const b of kids($("setHints"))) b.classList.toggle("btn--on", Number(b.dataset.level) === settings.hints);
  $("setHintMaxOut").textContent = settings.hintMax ? String(settings.hintMax) : "∞";
  hintLeftUi();
  if (settings.hints === HINT.none) later.clearHint();
}
export function showSettings() {
  document.body.classList.toggle("nohelp", !settings.help);
  for (const [id, k] of TOGGLES) {
    $(id).textContent = settings[k] ? t("Sì") : t("No");
    $(id).classList.toggle("btn--on", settings[k]);
  }
  for (const [id, k] of SPEED_SLIDERS) {
    $<HTMLInputElement>(id).value = String(settings[k]);
    $(id + "Out").textContent = Number(settings[k]).toLocaleString(locale()) + "×";
  }
  for (const [id, k] of [...GAP_SLIDERS, ...BEVEL_SLIDERS, ...LIGHT_SLIDERS]) { $<HTMLInputElement>(id).value = String(settings[k]); $(id + "Out").textContent = settings[k] + "%"; }
  for (const [id, k] of COUNT_SLIDERS) { $<HTMLInputElement>(id).value = String(settings[k]); $(id + "Out").textContent = String(settings[k]); }
  for (const [id, k] of CHOICE_SEGS) for (const b of kids($(id))) b.classList.toggle("btn--on", b.dataset.v === settings[k]);
  showPlugins();
  showKeys();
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
/** The settings whose value is of type T. */
type KeysOf<T> = { [K in SettingKey]: Settings[K] extends T ? K : never }[SettingKey];
// the rows of ⚙: element id and the setting it shows
const CHOICE_SEGS: [string, KeysOf<string>][] = [["setZoomBtns", "zoomBtns"], ["setEmptyCells", "emptyCells"], ["setDifficulty", "difficulty"]];
const BEVEL_SLIDERS: [string, KeysOf<number>][] = [["setBevel", "bevel"], ["setBevelFixed", "bevelFixed"]];
const GAP_SLIDERS: [string, KeysOf<number>][] = [["setGapStart", "gapStart"], ["setGapMove", "gapMove"], ["setGapFixed", "gapFixed"]];
const LIGHT_SLIDERS: [string, KeysOf<number>][] = [["setLight", "light"]];
const COUNT_SLIDERS: [string, KeysOf<number>][] = [["setHintLocal", "hintLocal"], ["setHintMax", "hintMax"]];
const SPEED_SLIDERS: [string, KeysOf<number>][] = [["setSens", "sens"], ["setViewSpeed", "viewSpeed"]];
const TOGGLES: [string, KeysOf<boolean>][] = [["setShadows", "shadows"], ["setHelp", "help"], ["setZones", "zones"], ["setArrows", "arrows"], ["setOutToTray", "outToTray"], ["setSkipTurns", "skipTurns"], ["setOneAxis", "oneAxis"], ["setClickOut", "clickOut"], ["setZonesOne", "zonesOne"], ["setSelFrame", "selFrame"], ["setShowOverlap", "showOverlap"], ["setFreeOnDrop", "freeOnDrop"], ["setReactions", "reactions"], ["setSolCount", "solCount"], ["setSolLocal", "solLocal"], ["setSearchDone", "searchDone"], ["setBevelRound", "bevelRound"], ["setFacePrint", "facePrint"], ["setTagTabs", "tagTabs"], ["setProgress", "progress"]];
for (const [id, k] of TOGGLES)
  $(id).addEventListener("click", () => {
    settings[k] = !settings[k];
    saveSettings();
    if (k === "shadows") applyShadows();
    if (k === "solCount" || k === "solLocal") { state.countKey = ""; later.countSolutions(); }
    if (k === "searchDone") updateSearchDone();
    if (k === "facePrint") buildPreview();
    showSettings();
  });
for (const [id, k] of GAP_SLIDERS)
  $(id).addEventListener("input", () => {
    settings[k] = Number($<HTMLInputElement>(id).value);
    saveSettings(); showSettings();
    for (const v of views) v.rebuild(); // the tray's pictures too
    buildPreview();
  });
for (const [id, k] of [...BEVEL_SLIDERS, ...LIGHT_SLIDERS, ...SPEED_SLIDERS, ...COUNT_SLIDERS])
  $(id).addEventListener("input", () => { settings[k] = Number($<HTMLInputElement>(id).value); saveSettings(); showSettings(); });
// some browsers send "input" while picking, others only "change" when the picker closes
for (const ev of ["input", "change"]) $<HTMLInputElement>("bgPick").addEventListener(ev, () => { settings.bg = $<HTMLInputElement>("bgPick").value; saveSettings(); applyBackground(); });
for (const b of kids($("bgSwatches"))) b.addEventListener("click", () => { settings.bg = b.dataset.bg ?? ""; saveSettings(); applyBackground(); });
$<HTMLButtonElement>("bgDefault").addEventListener("click", () => { settings.bg = ""; saveSettings(); applyBackground(); });
for (const ev of ["input", "change"]) $("lightPick").addEventListener(ev, () => { settings.lightColor = lightColor($<HTMLInputElement>("lightPick").value); saveSettings(); applyLight(); });
$("lightDefault").addEventListener("click", () => { settings.lightColor = WHITE; saveSettings(); applyLight(); });
for (const ev of ["input", "change"]) $("logoPick").addEventListener(ev, () => { settings.logoColor = logoColor($<HTMLInputElement>("logoPick").value); saveSettings(); applyLogo(); });
export const printBox = createPrintBox({ sides: "setPrintSides", what: "setPrintWhat", text: "setPrintText", button: "btn btn--small", on: "btn--on" }, () => { settings.print = printBox.code(); saveSettings(); applyFacePrint(); });
$("logoDefault").addEventListener("click", () => { settings.logoColor = LOGO_GOLD; saveSettings(); applyLogo(); });
for (const [id, k] of CHOICE_SEGS)
  for (const b of kids($(id))) b.addEventListener("click", () => { settings[k] = b.dataset.v ?? ""; saveSettings(); showSettings(); });
for (const b of kids($("setHints")))
  b.addEventListener("click", () => { settings.hints = Number(b.dataset.level); saveSettings(); showSettings(); });
$<HTMLButtonElement>("setReset").addEventListener("click", () => {
  if (state.admin) { state.admin.reset(); return; }
  fixed.under(() => Object.assign(settings, BASE_SETTINGS));
  saveSettings();
  applyShadows();
  later.countSolutions();
  showSettings();
  toast(t("Impostazioni ripristinate."));
});

provide({ printBox, showSettings });
