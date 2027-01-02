// The profiles: the panel with fewer rows, the admin version.
import { $, find } from "../dom.js?v=72d9f20043";
import { DEFAULT_PANEL, DEFAULT_PROFILE, clearOwnChoices, deleteLocalProfile, encodeProfile, fileProfiles, localProfiles, saveLocalProfile } from "../profiles.js?v=72d9f20043";
import { removeProfile, sendProfile, tableProfiles } from "../profiles-db.js?v=72d9f20043";
import { gameHome } from "../old-address.js?v=72d9f20043";
import { parseColor } from "../material.js?v=72d9f20043";
import { t } from "./language.js?v=72d9f20043";
import { ADMIN, BASE_SETTINGS, CHOICES, CONTROLS, OWN_KEYS, SETTINGS, byName, fixed, generalSetting, profile, reduced, settings, tidySettings } from "./settings.js?v=72d9f20043";
import { views } from "./views.js?v=72d9f20043";
import { applyControls } from "./controls.js?v=72d9f20043";
import { buildPreview } from "./challenge.js?v=72d9f20043";
import { applyColors } from "./colors.js?v=72d9f20043";
import { applyShadows, showSettings } from "./settings-panel.js?v=72d9f20043";
import { state } from "./state.js?v=72d9f20043";
import { later } from "./links.js?v=72d9f20043";
// profiles: the reduced panel (?profile=) and the admin version (/admin), see js/profiles.js
export const setRows = [...document.querySelectorAll("#settingsPanel .setrow[data-set]")];
/** The rows every player has, whatever the profile: how a keyboard is used is theirs. */
const ALWAYS = ["keys", "reset"];
/** Hides the section titles with no row left under them («Ripristina» alone does not keep one). */
function tidySections() {
    for (const h of document.querySelectorAll("#settingsPanel .settings__body > h3")) {
        let n = h.nextElementSibling, any = false;
        for (; n && n.tagName !== "H3"; n = n.nextElementSibling)
            if ([n, ...n.querySelectorAll(".setrow")].some((r) => r.matches(".setrow[data-set]:not([data-set=reset])") && !r.classList.contains("hidden")))
                any = true;
        h.classList.toggle("hidden", !any);
    }
    for (const s of document.querySelectorAll("#plugins .plugin"))
        s.classList.toggle("hidden", !s.querySelector(".setrow:not(.hidden)"));
}
if (reduced && profile) {
    const keep = new Set([...profile.panel, ...ALWAYS]);
    for (const r of setRows)
        r.classList.toggle("hidden", !keep.has(r.dataset.set ?? ""));
    tidySections();
    $("profileBar").textContent = t("Profilo «{name}»", { name: profile.name });
    $("profileBar").classList.remove("hidden");
}
/** Everything the settings change, in the game and in the panel: many changed at once. */
export function showAllSettings() {
    tidySettings();
    applyColors();
    applyControls();
    applyShadows();
    for (const v of views)
        v.rebuild();
    buildPreview();
    showSettings();
    state.countKey = "";
    later.countSolutions();
}
/** The profile the admin is making: the settings changed from the defaults, the colour, the controls, the rows ticked. */
function currentProfile(name) {
    const out = {};
    for (const k of Object.keys(SETTINGS))
        if (generalSetting(k) !== byName(SETTINGS)[k])
            out[k] = generalSetting(k);
    return {
        name, settings: out, color: String(generalSetting("color")), controls: String(generalSetting("controls")),
        panel: setRows.filter((r) => find(r, ".admin__pick")?.checked).map((r) => r.dataset.set ?? "").filter((k, i, a) => a.indexOf(k) === i),
    };
}
if (ADMIN) {
    $("adminBox").classList.remove("hidden");
    document.body.classList.add("admin");
    const seen = new Set();
    for (const r of setRows) {
        const k = r.dataset.set ?? "";
        if (ALWAYS.includes(k) || seen.has(k))
            continue; // one tick per setting (the background has two rows)
        seen.add(k);
        const box = document.createElement("input");
        box.type = "checkbox";
        box.className = "admin__pick";
        box.title = "I giocatori con il profilo possono cambiarla";
        box.setAttribute("aria-label", "Visibile nel profilo: " + k);
        box.addEventListener("change", () => saveEditing());
        r.prepend(box);
    }
    let [inTable, inFile] = await Promise.all([tableProfiles(), fileProfiles()]);
    /** The profiles everyone has: the server's table, and the file for the ones it lacks. */
    let shared = {};
    function setTable(table) { inTable = table; shared = { ...inFile, ...table }; }
    setTable(inTable);
    const all = () => ({ ...shared, ...localProfiles() });
    const status = (t) => { $("adStatus").textContent = t; };
    /** The profile the changes go into. */
    let editing = profile?.name ?? DEFAULT_PROFILE;
    function setEditing(name) {
        editing = name;
        $("adName").value = name;
        $("adEditing").textContent = name === DEFAULT_PROFILE ? `«${name}»: la versione semplice` : `«${name}»`;
        fillList();
    }
    function fillList() {
        const sel = $("adProfiles"), mine = localProfiles();
        sel.textContent = "";
        for (const n of Object.keys(all())) {
            const o = document.createElement("option");
            o.value = n;
            o.textContent = n + (mine[n] ? "" : " (condiviso)");
            sel.append(o);
        }
        sel.value = editing;
    }
    /** Saves the settings of now in the profile being edited; the choices played with it here give way. */
    function saveEditing() {
        const ok = saveLocalProfile(currentProfile(editing));
        if (ok)
            clearOwnChoices(editing, OWN_KEYS);
        status(ok ? `Salvato in «${editing}» in questo browser: ricarica il gioco per vederlo. «Pubblica per tutti» lo dà a tutti.`
            : "Questo browser non salva niente (navigazione privata?).");
        fillList();
        return ok;
    }
    const tick = (panel) => {
        for (const b of document.querySelectorAll(".admin__pick"))
            b.checked = panel.includes(b.closest(".setrow")?.dataset.set ?? "");
    };
    /** Puts settings, colour and controls in the panel and in the game; what is fixed for this figure stays. */
    function show(p, from) {
        fixed.under(() => {
            Object.assign(settings, from);
            for (const [k, v] of Object.entries(p.settings || {}))
                if (k in SETTINGS && typeof v === typeof byName(SETTINGS)[k] && (!CHOICES[k] || CHOICES[k].includes(v)))
                    byName(settings)[k] = v;
            if (p.color)
                state.mono = p.color === "multi" ? null : parseColor(p.color) || state.mono;
            if (p.controls && CONTROLS.includes(p.controls))
                state.controlsMode = p.controls;
        });
        showAllSettings();
    }
    /** Opens a profile to edit it. */
    function edit(name) {
        const p = all()[name];
        if (!p)
            return;
        show(p, SETTINGS);
        tick(p.panel || DEFAULT_PANEL);
        setEditing(name);
    }
    state.admin = {
        changed() { later.saveFixed(); saveEditing(); },
        // back to the shared profile; one that is only in this browser goes back to how it was opened
        reset() {
            if (shared[editing]) {
                deleteLocalProfile(editing);
                clearOwnChoices(editing, OWN_KEYS);
                edit(editing);
            }
            else {
                show({}, BASE_SETTINGS);
                saveEditing();
            }
            status(`«${editing}» ripristinato.`);
        },
    };
    // once published, the copy of this browser is no longer needed: from then on it follows the shared one
    if (shared[editing] && JSON.stringify(localProfiles()[editing]) === JSON.stringify(shared[editing]))
        deleteLocalProfile(editing);
    tick(profile?.panel || DEFAULT_PANEL);
    setEditing(editing);
    $("adLoad").addEventListener("click", () => {
        edit($("adProfiles").value);
        status(`Caricato «${editing}»: le modifiche vanno lì.`);
    });
    $("adSave").addEventListener("click", () => {
        const name = $("adName").value.trim().replace(/[^\w\- àèéìòù]/gi, "").slice(0, 40).trim();
        if (!name) {
            status("Scrivi un nome per il profilo.");
            return;
        }
        setEditing(name);
        saveEditing();
    });
    /** Why the server did not take a change, for the admin. */
    const WHY = {
        old: "il server va aggiornato e riavviato (non ha ancora la tabella watermarksNT)", refused: "non hai il permesso (ricarica la pagina per entrare di nuovo)",
        invalid: "il server non accetta questo nome o un valore", silent: "il server non risponde",
    };
    let toDelete = ""; // a profile of everyone goes away at the second press
    $("adProfiles").addEventListener("change", () => { toDelete = ""; });
    $("adDelete").addEventListener("click", async () => {
        const n = $("adProfiles").value;
        const gone = (text) => { if (n === editing)
            edit(all()[n] ? n : DEFAULT_PROFILE);
        else
            fillList(); status(text); };
        if (localProfiles()[n]) {
            deleteLocalProfile(n);
            gone(`Eliminato «${n}» da questo browser.` + (shared[n] ? " Resta quello di tutti." : ""));
        }
        else if (!inTable[n])
            status(`«${n}» sta in data/profiles.json: si toglie solo da lì, su GitHub.`);
        else if (toDelete !== n) {
            toDelete = n;
            status(`«${n}» è di tutti: tocca ancora «Elimina» per toglierlo dal database.`);
            return;
        }
        else {
            const now = await removeProfile(n);
            if (typeof now === "string")
                status(`«${n}» non è stato eliminato: ${WHY[now]}.`);
            else {
                setTable(now);
                gone(`Eliminato «${n}» dal database.` + (inFile[n] ? " Ora vale quello di data/profiles.json." : ""));
            }
        }
        toDelete = "";
    });
    $("adLink").addEventListener("click", () => {
        const p = currentProfile(editing);
        // the name when everyone has this very profile, otherwise the profile itself in the link
        const same = shared[editing] && JSON.stringify(shared[editing]) === JSON.stringify(p);
        const url = new URL(gameHome());
        url.search = "?profile=" + (same ? encodeURIComponent(editing) : encodeProfile(p)); // base64url: nothing to escape
        // the link shows at once; the copy may be refused or wait for a permission
        status(url.href);
        $("adStatus").dataset.link = url.href;
        navigator.clipboard?.writeText(url.href).then(() => status("Link copiato: " + url.href), () => { });
    });
    /** The file of the profiles, with all those of everyone and the one being edited in it. */
    const newSharedFile = () => JSON.stringify({ ...shared, [editing]: currentProfile(editing) }, null, 2) + "\n";
    function download() {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([newSharedFile()], { type: "application/json" }));
        a.download = "profiles.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    $("adPublish").addEventListener("click", async (e) => {
        const button = e.currentTarget, p = currentProfile(editing), text = JSON.stringify(p);
        button.disabled = true;
        status(`Salvo «${p.name}» nel database…`);
        const now = await sendProfile(p);
        button.disabled = false;
        if (typeof now === "string") {
            status(`«${p.name}» non è nel database: ${WHY[now]}. Le modifiche restano in questo browser.`);
            return;
        }
        setTable(now);
        // the copy of this browser gives way, unless it was changed meanwhile
        if (JSON.stringify(localProfiles()[p.name]) === text)
            deleteLocalProfile(p.name);
        clearOwnChoices(p.name, OWN_KEYS);
        fillList();
        status(`«${p.name}» è nel database: vale per tutti, da adesso.`);
    });
    $("adExport").addEventListener("click", () => {
        download();
        status("Scaricato profiles.json: è la copia di riserva, per i profili che non sono nel database (web-src/data/ su GitHub).");
    });
}
