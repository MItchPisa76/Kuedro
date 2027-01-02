// The bundles of levels and the codes: a locked figure opens with a code that gives its bundle.
import { $ } from "../dom.js?v=b9f48ae0b9";
import { dayOf, findCode, wordsIn } from "../distribution/offers.js?v=b9f48ae0b9";
import { currentLanguage } from "../i18n.js?v=b9f48ae0b9";
import { config, gifts, offers, useCode } from "./distribution.js?v=b9f48ae0b9";
import { t } from "./language.js?v=b9f48ae0b9";
import { toast } from "./ui.js?v=b9f48ae0b9";
import { offerInput, offerNote, showOffer } from "./offer-window.js?v=b9f48ae0b9";
const bundleOf = (goal) => offers.bundles.find((b) => b.id === goal.bundle);
export const isLockedGoal = (goal) => bundleOf(goal)?.access === "locked" && !gifts.bundles.has(goal.bundle);
/** On the card: the name of its bundle. */
export const bundleNote = (goal) => { const b = bundleOf(goal); return b ? wordsIn(b.name, currentLanguage().id) : ""; };
const close = () => ({ id: "close", text: t("Chiudi") });
/** The window of a locked figure; true when it is not locked any more. */
export async function openBundle(goal) {
    const bundle = bundleOf(goal), choices = [];
    if (config.modules.codes)
        choices.push({ id: "code", text: t("🎟 Hai un codice?") });
    if (bundle.shop)
        choices.push({ id: "shop", text: t("Vai al negozio"), link: bundle.shop });
    const name = bundleNote(goal), n = bundle.figures.length;
    const chosen = await showOffer({ title: name, text: n === 1 ? t("Un livello in più, da sbloccare.") : t("{n} livelli in più, da sbloccare.", { n }), choices: [...choices, close()] });
    if (chosen === "code")
        await askCode();
    return !isLockedGoal(goal);
}
const WHY = { unknown: () => t("Questo codice non c'è: controlla come è scritto."), early: () => t("Questo codice non vale ancora."), late: () => t("Questo codice è scaduto.") };
/** Asks for a code; true when one was good. */
export async function askCode() {
    let percent = 0, link = "";
    const tryIt = async () => {
        const found = await findCode(offers, offerInput(), dayOf(new Date()));
        if (found.is !== "good") {
            offerNote(WHY[found.is]());
            return true;
        }
        useCode(found.code);
        ({ percent = 0, link = "" } = found.code.gives);
        return false;
    };
    const chosen = await showOffer({ title: t("Il tuo codice"), input: { label: t("Il tuo codice") }, choices: [{ id: "use", text: t("Usa il codice"), stays: tryIt }, close()] });
    if (chosen !== "use")
        return false;
    if (percent)
        await showOffer({ title: t("Sconto del {n}%", { n: percent }), text: t("Lo trovi già applicato nel negozio."), choices: [{ id: "shop", text: t("Vai al negozio"), link }, close()] });
    else
        toast(t("Codice accettato. Grazie!"), 4000);
    return true;
}
$("codeBtn").classList.toggle("hidden", !config.modules.codes);
