// What kind of device this is, and how the game was chosen to be on it (../distribution/contract.ts, Device). Without a choice: as always.
import { offers } from "./distribution.js?v=6295334295";
import { t } from "./language.js?v=6295334295";
import { $ } from "../dom.js?v=6295334295";
/** A screen for fingers that is small on one side: a tablet is not a phone. */
const onPhone = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
const onIphone = /iPhone|iPod/.test(navigator.userAgent);
export const deviceKind = !onPhone ? "web" : onIphone ? "ios" : "android";
export const device = offers.devices?.[deviceKind];
if (device)
    document.documentElement.style.setProperty("--logo-size", String(device.title / 100));
/** The zoom the game opens with: below 1 is nearer. */
export const homeZoom = device ? 100 / device.figure : 1;
// ---------------------------------------------------------------- full screen
const KEY = "kuedro.fullScreen"; // for this tab: who left the full screen is not put back in it with every figure
const left = () => { try {
    return sessionStorage.getItem(KEY) === "left";
}
catch {
    return false;
} };
/** Browsers allow it only from a touch, and leave it whenever the page loads again: so the first touch of every page. */
async function fillScreen() {
    if (document.fullscreenElement || left())
        return;
    try {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
        if (device.hold === "landscape")
            await screen.orientation.lock?.("landscape");
    }
    catch { /* the game goes on as it is */ }
}
if (device?.full && document.fullscreenEnabled) {
    addEventListener("click", fillScreen, { once: true, capture: true });
    // a page that is going away leaves it too: that is not the player's wish
    let going = false;
    addEventListener("pagehide", () => { going = true; });
    document.addEventListener("fullscreenchange", () => {
        if (document.fullscreenElement)
            return;
        setTimeout(() => { if (!going && !document.hidden)
            try {
                sessionStorage.setItem(KEY, "left");
            }
            catch { /* asked again on the next page */ } }, 500);
    });
}
// ---------------------------------------------------------------- the tip for an iPhone
const TIP_KEY = "kuedro.homeTip";
const read = () => { try {
    return localStorage.getItem(TIP_KEY) !== null;
}
catch {
    return false;
} };
/** Not where the game is on the Home Screen already, nor inside another page, which cannot be put there. */
const helps = onIphone && !matchMedia("(display-mode: standalone)").matches && !navigator.standalone && self === top;
if (device?.tip && helps && !read()) {
    const box = $("homeTip"), words = document.createElement("div"), title = document.createElement("b"), fine = document.createElement("button");
    title.textContent = t("Gioca senza la barra degli indirizzi");
    words.append(title, document.createElement("br"), t("Tocca Condividi nel browser, poi «Aggiungi alla schermata Home», e apri il gioco da lì. Lì impostazioni e codici ripartono da capo."));
    fine.className = "btn btn--small";
    fine.textContent = t("Ho capito");
    fine.addEventListener("click", () => { box.classList.add("hidden"); try {
        localStorage.setItem(TIP_KEY, "1");
    }
    catch { /* shown again next time */ } });
    box.append(words, fine);
    box.classList.remove("hidden");
}
