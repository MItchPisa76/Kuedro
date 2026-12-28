// The plugins in ⚙ (../visitors/: the cat): a section each, with its switch at the top right and all its options.
// The rows are made from the plugin; as every other row of ⚙ they have `data-set`, so the profiles, the ticks and the 📌 of
// the admin version find them. Loaded before the modules that look for the rows.
import { $ } from "../dom.js";
import { VISITOR, modeChoices, type VisitorPlugin } from "../visitor.js";
import { VISITORS } from "../visitors/index.js";
import type { SettingValue } from "../profiles.js";
import { t } from "./language.js";
import { byName, saveSettings, settings } from "./settings.js";

/** An element with its properties and what is in it. */
type Tags = HTMLElementTagNameMap;
function el<K extends keyof Tags>(tag: K, props: object = {}, ...inside: (Node | string)[]): Tags[K] {
  const e: HTMLElement = document.createElement(tag);
  Object.assign(e, props);
  e.append(...inside);
  return e as Tags[K];
}
/** The id of the control of a setting: catAfter → setCatAfter. */
const idOf = (key: string) => "set" + key[0].toUpperCase() + key.slice(1);
const row = (key: string, ...inside: Node[]) => { const r = el("div", { className: "setrow" }, ...inside); r.dataset.set = key; return r; };
const change = (key: string, value: SettingValue) => { byName(settings)[key] = value; saveSettings(); showPlugins(); };

/** The section of a plugin; `show` brings it up to date with the settings. */
function sectionOf(p: VisitorPlugin): { section: HTMLElement; show(): void } {
  const { on, after, mode, stays, permanent } = p.settings, now = (k: string) => byName(settings)[k];

  const name = t(p.name);
  const enable = el("input", { type: "checkbox", id: idOf(on) });
  enable.addEventListener("change", () => change(on, enable.checked));
  const enableRow = row(on, el("label", {}, t("Abilita") + " ", enable));
  const head = el("div", { className: "plugin__head" }, el("h4", { textContent: `${p.icon} ${name}`, title: t(p.about) }), enableRow);

  const wait = el("input", { type: "range", id: idOf(after), min: String(VISITOR.after.min), max: String(VISITOR.after.max), step: "30", ariaLabel: t("{name}: secondi senza mosse prima che arrivi", { name }) });
  const waitOut = el("output", { id: idOf(after) + "Out" });
  wait.addEventListener("input", () => change(after, Number(wait.value)));

  const modes = modeChoices(p).map(({ id, label, title }) => {
    const b = el("button", { className: "btn btn--small", textContent: t(label), title: t(title) });
    b.dataset.v = id;
    b.addEventListener("click", () => change(mode, id));
    return b;
  });
  const toggles = ([
    [stays, t("Poi resta nei paraggi"), t("Si ferma vicino alla figura, si lava e riposa; se lo lasci stare gioca con i pezzi fuori, uno alla volta: li allontana e li ripone nel vassoio. No: se ne va")],
    [permanent, t("Danni permanenti anche se lo scacci"), t("Sì: se lo scacci i pezzi restano dove li ha messi. No: se lo tocchi scappa e la figura torna com'era")],
  ] as const).map(([key, textContent, title]) => {
    const b = el("button", { className: "btn btn--small btn--toggle", id: idOf(key) });
    b.addEventListener("click", () => change(key, !now(key)));
    return { key, b, row: row(key, el("span", { textContent, title }), b) };
  });

  const section = el("section", { className: "plugin", id: "plugin-" + p.id, ariaLabel: `Plugin ${name}` }, head,
    row(after, el("span", { textContent: t("Arriva dopo") }), wait, waitOut),
    row(mode, el("span", { textContent: t("Che cosa fa") }), el("span", { className: "seg", id: idOf(mode) }, ...modes)),
    ...toggles.map((t) => t.row));
  return {
    section,
    show() {
      enable.checked = !!now(on);
      section.classList.toggle("plugin--off", !now(on));
      wait.value = String(now(after));
      waitOut.textContent = now(after) + " s";
      for (const b of modes) b.classList.toggle("btn--on", b.dataset.v === now(mode));
      for (const { key, b } of toggles) { b.textContent = now(key) ? t("Sì") : t("No"); b.classList.toggle("btn--on", !!now(key)); }
    },
  };
}
const sections = VISITORS.map(sectionOf);
$("plugins").append(...sections.map((s) => s.section));
export function showPlugins() { for (const s of sections) s.show(); }
