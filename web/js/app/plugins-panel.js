// The plugins in ⚙ (../plugins.ts): a section each, with its switch at the top right and all its options.
// The rows are made from the plugin; as every other row of ⚙ they have `data-set`, so the profiles, the ticks and the 📌 of
// the admin version find them. Loaded before the modules that look for the rows.
import { $ } from "../dom.js?v=fbaa5058c9";
import { PLUGINS } from "../plugins.js?v=fbaa5058c9";
import { t } from "./language.js?v=fbaa5058c9";
import { hasTouch } from "./controls.js?v=fbaa5058c9";
import { ADMIN, byName, saveSettings, settings } from "./settings.js?v=fbaa5058c9";
function el(tag, props = {}, ...inside) {
    const e = document.createElement(tag);
    Object.assign(e, props);
    e.append(...inside);
    return e;
}
/** The id of the control of a setting: catAfter → setCatAfter. */
const idOf = (key) => "set" + key[0].toUpperCase() + key.slice(1);
const row = (key, ...inside) => { const r = el("div", { className: "setrow" }, ...inside); r.dataset.set = key; return r; };
const change = (key, value) => { byName(settings)[key] = value; saveSettings(); showPlugins(); };
/** A row of the section and what brings it up to date with its setting. */
function rowOf(r, name) {
    const now = () => byName(settings)[r.key], id = idOf(r.key), label = el("span", { textContent: t(r.label) });
    if (r.kind === "range") {
        const input = el("input", { type: "range", id, min: String(r.min), max: String(r.max), step: String(r.step), ariaLabel: t(r.aria, { name }) });
        const out = el("output", { id: id + "Out" });
        input.addEventListener("input", () => change(r.key, Number(input.value)));
        return { row: row(r.key, label, input, out), show() { input.value = String(now()); out.textContent = `${now()} ${r.unit}`; } };
    }
    if (r.kind === "choice") {
        const buttons = r.choices.map((c) => {
            const b = el("button", { className: "btn btn--small", textContent: t(c.label), title: c.title ? t(c.title) : "" });
            b.dataset.v = c.id;
            b.addEventListener("click", () => change(r.key, c.id));
            return b;
        });
        return { row: row(r.key, label, el("span", { className: "seg", id }, ...buttons)), show() { for (const b of buttons)
                b.classList.toggle("btn--on", b.dataset.v === now()); } };
    }
    label.title = t(r.title);
    const b = el("button", { className: "btn btn--small btn--toggle", id });
    b.addEventListener("click", () => change(r.key, !now()));
    return { row: row(r.key, label, b), show() { b.textContent = now() ? t("Sì") : t("No"); b.classList.toggle("btn--on", !!now()); } };
}
/** The section of a plugin; `show` brings it up to date with the settings. */
function sectionOf(p) {
    const name = t(p.name);
    const enable = el("input", { type: "checkbox", id: idOf(p.on) });
    enable.addEventListener("change", () => change(p.on, enable.checked));
    const head = el("div", { className: "plugin__head" }, el("h4", { textContent: `${p.icon} ${name}`, title: t(p.about) }), row(p.on, el("label", {}, t("Abilita") + " ", enable)));
    const rows = p.rows.map((r) => rowOf(r, name));
    const section = el("section", { className: "plugin", id: "plugin-" + p.id, ariaLabel: `Plugin ${name}` }, head, ...rows.map((r) => r.row));
    return {
        section,
        show() {
            const on = !!byName(settings)[p.on];
            enable.checked = on;
            section.classList.toggle("plugin--off", !on);
            for (const r of rows)
                r.show();
        },
    };
}
// the admin version has them all: a profile made on a computer is for the phones too
const sections = PLUGINS.filter((p) => !p.touch || hasTouch || ADMIN).map(sectionOf);
$("plugins").append(...sections.map((s) => s.section));
export function showPlugins() { for (const s of sections)
    s.show(); }
