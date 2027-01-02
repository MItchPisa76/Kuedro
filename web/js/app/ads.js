// When an ad may show, and which: the platform's first (../distribution/contract.ts, Host), ours when it has none. Only between
// two games, never while one is played. All off unless the distribution of this copy turns it on.
import { $ } from "../dom.js?v=e06e55ac1d";
import { adIsDue, dayOf, pickAd, wordsIn } from "../distribution/offers.js?v=e06e55ac1d";
import { currentLanguage } from "../i18n.js?v=e06e55ac1d";
import { config, gifts, host, offers } from "./distribution.js?v=e06e55ac1d";
import { t } from "./language.js?v=e06e55ac1d";
import { game } from "./current-game.js?v=e06e55ac1d";
import { toast } from "./ui.js?v=e06e55ac1d";
import { showOffer } from "./offer-window.js?v=e06e55ac1d";
import { askCode } from "./bundles.js?v=e06e55ac1d";
import { showTotals } from "./goal-menu.js?v=e06e55ac1d";
import { giveHint } from "./hint-limit.js?v=e06e55ac1d";
import { menuOpen } from "./keyboard.js?v=e06e55ac1d";
import { state } from "./state.js?v=e06e55ac1d";
import { provide } from "./links.js?v=e06e55ac1d";
const { ads, "own-ads": own } = config.modules;
const words = (w) => wordsIn(w, currentLanguage().id);
const ourAd = (place) => (own?.[place] && !gifts.noAds ? pickAd(offers.ownAds, place, dayOf(new Date()), Math.random()) : null);
// ---------------------------------------------------------------- between two games
const KEY = "kuedro.ads"; // for this tab: choosing a figure loads the page again
let pace = { finished: 0, last: 0 };
try {
    pace = { ...pace, ...JSON.parse(sessionStorage.getItem(KEY) || "{}") };
}
catch { /* from zero */ }
const keepPace = () => { try {
    sessionStorage.setItem(KEY, JSON.stringify(pace));
}
catch { /* only until the page is left */ } };
if (ads || own) {
    let wasSolved = game.solved;
    game.onChange(() => {
        if (game.solved && !wasSolved && state.partyReady) {
            pace.finished++;
            keepPace();
        } // not one the session puts back
        wasSolved = game.solved;
    });
}
let platformAd = false;
/** While the platform shows its ad nothing of the page answers; what its SDK adds does. It is told first that nobody plays. */
async function withPageStill(show) {
    const page = [...document.body.children].filter((el) => !el.hasAttribute("inert"));
    for (const el of page)
        el.setAttribute("inert", "");
    platformAd = true;
    tellPlaying();
    try {
        return await show();
    }
    finally {
        platformAd = false;
        for (const el of page)
            el.removeAttribute("inert");
    }
}
let busy = false;
/** Goes on with the next game, after an ad if it is time for one. */
export function beforeNextGame(go) {
    if (busy)
        return;
    const rules = ads ?? own, now = Date.now();
    if (!rules || gifts.noAds || !adIsDue(pace, rules, now)) {
        go();
        return;
    }
    busy = true;
    showAd().then((shown) => { if (shown) {
        pace = { finished: 0, last: Date.now() };
        keepPace();
    } })
        .finally(() => { busy = false; go(); });
}
async function showAd() {
    if (host?.capabilities.midgameAds && (await withPageStill(() => host.showMidgameAd())) === "shown")
        return true;
    const ad = ourAd("between");
    if (!ad)
        return false;
    await showOffer({ label: t("Pubblicità"), title: words(ad.title), text: words(ad.text), picture: ad.picture,
        choices: [{ id: "close", text: t("Continua a giocare") }, { id: "open", text: words(ad.button), link: ad.link }] });
    return true;
}
// ---------------------------------------------------------------- in the menu of the figures
export function showMenuAd() {
    const box = $("menuAd"), ad = ourAd("menu");
    box.classList.toggle("hidden", !ad);
    if (!ad)
        return;
    const text = document.createElement("div"), label = document.createElement("small"), title = document.createElement("b"), link = document.createElement("a");
    label.textContent = t("Pubblicità");
    title.textContent = words(ad.title);
    text.append(label, title, " ", words(ad.text));
    Object.assign(link, { className: "btn btn--small", href: ad.link, target: "_blank", rel: "noopener", textContent: words(ad.button) });
    const picture = ad.picture ? [Object.assign(document.createElement("img"), { src: ad.picture, alt: "" })] : [];
    box.replaceChildren(...picture, text, link);
}
$("codeBtn").addEventListener("click", async () => { if (await askCode()) {
    showTotals();
    showMenuAd();
} });
// ---------------------------------------------------------------- a video for one more hint
let noVideos = false; // the platform had none: not offered again on this page
/** With no hints left: offers a video for one more. False when there is nothing to offer. */
export function offerHint() {
    if (!ads?.rewarded || !host?.capabilities.rewardedAds || noVideos)
        return false;
    showOffer({ title: t("Aiuti finiti"), text: t("Guarda un video e ne hai un altro per questa partita."),
        choices: [{ id: "video", text: t("🎬 Guarda il video") }, { id: "close", text: t("No, grazie") }] })
        .then(async (chosen) => {
        if (chosen !== "video")
            return;
        const answer = await withPageStill(() => host.showRewardedAd());
        if (answer === "rewarded") {
            giveHint();
            toast(t("Hai un aiuto in più."), 4000);
        }
        else if (answer === "unavailable") {
            noVideos = true;
            toast(t("Nessun video disponibile adesso."), 4000);
        }
    });
    return true;
}
// ---------------------------------------------------------------- the platform knows when one plays
let playing = false;
function tellPlaying() {
    const now = !game.solved && !menuOpen() && !document.hidden && !platformAd;
    if (now !== playing) {
        playing = now;
        if (now)
            host?.gameplayStart();
        else
            host?.gameplayStop();
    }
}
if (host) {
    host.ready();
    setInterval(tellPlaying, 500);
}
provide({ beforeNextGame, offerHint, showMenuAd });
