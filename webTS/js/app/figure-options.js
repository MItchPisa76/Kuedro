// The options fixed for a figure.
import { $ } from "../dom.js?v=4067d4087b";
import { codeOf } from "../figures.js?v=4067d4087b";
import { newGoals } from "../goal-sources.js?v=4067d4087b";
import { changeGoal } from "../shared-figures.js?v=4067d4087b";
import { canBeFixed, readOpts } from "../level-options.js?v=4067d4087b";
import { t } from "./language.js?v=4067d4087b";
import { ADMIN, fixed } from "./settings.js?v=4067d4087b";
import { goal, goalLabel, sourcesOn } from "./current-game.js?v=4067d4087b";
import { applyFacePrint } from "./figure-print.js?v=4067d4087b";
import { setRows, showAllSettings } from "./profiles-panel.js?v=4067d4087b";
import { state } from "./state.js?v=4067d4087b";
import { provide } from "./links.js?v=4067d4087b";
// the figure's own options: fixed for it in the admin version, for everyone, on the server (the column opts of
// goalsNT, js/level-options.js). They hold over the settings of the player and of the profile while it is played.
const rowsOf = (k) => setRows.filter((r) => r.dataset.set === k);
/** Marks the rows of the fixed settings: the player cannot change them. */
function showFixed() {
    for (const r of setRows) {
        const on = fixed.has(r.dataset.set ?? "");
        r.classList.toggle("setrow--fixed", on);
        r.inert = on && !ADMIN;
        r.title = on ? t("Fissa per questa figura") : "";
        const pin = r.querySelector(".admin__pin");
        pin?.setAttribute("aria-pressed", String(on));
        pin?.classList.toggle("btn--on", on);
    }
    const n = fixed.keys.length;
    $("adLevel").textContent = state.levelRow ? `«${state.levelRow.name}»: ${n === 1 ? "1 opzione fissa" : n ? `${n} opzioni fisse` : "nessuna opzione fissa"}`
        : state.levelRow === null ? `«${goalLabel(goal)}» non è in goalsNT: per darle opzioni sue salvala prima in «Crea una figura»` : "Il server non ha ancora risposto";
}
if (goal && sourcesOn().includes("goalsNT"))
    newGoals().then((table) => {
        state.levelRow = table.get(codeOf(goal)) ?? null;
        const inAddress = new URLSearchParams(location.search); // a setting of the address wins for this visit
        const some = Object.entries(state.levelRow?.opts ?? {}).filter(([k, v]) => (k === "print" || !inAddress.has(k)) && fixed.fix(k, v));
        if (some.length)
            showAllSettings();
        else
            applyFacePrint();
        showFixed();
    }).catch(() => { $("adLevel").textContent = "Il server non risponde: le opzioni della figura non si possono cambiare"; });
else
    $("adLevel").textContent = "La tabella goalsNT è spenta («Leggi figure e soluzioni da»)";
/** Sends changed options of the figure; null takes one off. */
async function sendOptions(opts) {
    if (!goal || !state.levelRow)
        return;
    const now = await changeGoal(codeOf(goal), { opts });
    $("adStatus").textContent = now?.opts ? `Salvato per «${state.levelRow.name}», per tutti.`
        : now ? "Il server va aggiornato: l'opzione vale solo adesso, qui." : "Il server non l'ha presa: l'opzione vale solo adesso, qui.";
    if (now?.opts)
        state.levelRow.opts = readOpts(now.opts);
}
/** The fixed settings just changed in the panel go to the figure, once the hand stops. */
let fixedTimer = 0;
export function saveFixed() {
    clearTimeout(fixedTimer);
    fixedTimer = window.setTimeout(() => {
        const changed = fixed.keys.filter((k) => fixed.value(k) !== state.levelRow?.opts?.[k]);
        if (changed.length)
            void sendOptions(Object.fromEntries(changed.map((k) => [k, fixed.value(k)])));
    }, 500);
}
if (ADMIN)
    for (const k of new Set(setRows.map((r) => r.dataset.set ?? ""))) {
        if (!canBeFixed(k) || fixed.value(k) === undefined)
            continue;
        const pin = document.createElement("button");
        pin.className = "btn btn--small admin__pin";
        pin.textContent = "📌";
        pin.title = "Fissa per questa figura: vale per tutti quando la giocano, al posto dell'impostazione generale";
        pin.setAttribute("aria-label", "Fissa per questa figura: " + k);
        pin.addEventListener("click", () => {
            if (!state.levelRow) {
                $("adStatus").textContent = $("adLevel").textContent;
                return;
            }
            if (fixed.has(k)) {
                fixed.free(k);
                void sendOptions({ [k]: null });
                showAllSettings();
            }
            else {
                fixed.fix(k, fixed.value(k));
                void sendOptions({ [k]: fixed.value(k) });
            }
            showFixed();
        });
        rowsOf(k)[0].append(pin);
    }
showFixed();
provide({ saveFixed });
