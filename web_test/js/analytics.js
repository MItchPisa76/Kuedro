// Google Analytics 4: whether it is on here, its script (loaded only after the player's yes), the events. The only file that
// talks to Google Analytics; what is measured is in play-log.ts. Settings and reports: ANALYTICS.md.
import { CONSENT_DAYS, consent, keepConsent } from "./consent.js?v=f35da1c0c8";
/** The «ID misurazione» of the data stream (G-…). Empty: no statistics, and nobody is asked anything. */
export const MEASUREMENT_ID = "G-YTCQFCF978";
/** The ID to use at this address, or "". Only the published game counts: not /admin nor web_test. On this computer ?ga=G-TEST tries it. */
export function idFor(href, id = MEASUREMENT_ID) {
    const { hostname, pathname, searchParams } = new URL(href);
    if (hostname === "localhost")
        return /^G-\w+$/.exec(searchParams.get("ga") ?? "")?.[0] ?? "";
    return hostname === "mitchpisa76.github.io" && /^\/Kuedro\/(web|webTS)\//.test(pathname) ? id : "";
}
export const statsId = typeof location === "undefined" ? "" : idFor(location.href);
/** ?ga=debug: the events are written in the console, wherever the game is and whatever the answer. */
const debug = typeof location !== "undefined" && new URLSearchParams(location.search).get("ga") === "debug";
const page = globalThis;
/** Google's own function: it wants the arguments object itself. */
function gtag(..._args) { (page.dataLayer ||= []).push(arguments); }
export const statsOn = () => !!statsId && consent() === "yes";
const offKey = `ga-disable-${statsId}`; // Google's switch
let loaded = false;
/** Loads the script, once, if the player agreed. */
export function startStats() {
    if (!statsOn())
        return;
    page[offKey] = false;
    if (loaded)
        return;
    loaded = true;
    // all of this before "js": from that command on Google's tag starts by itself, and what comes later is too late for the first
    // event and the cookies. Not as parameters of "config": Google no longer reads them for new properties (checked on ours, 2026-12)
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
    gtag("set", {
        // never the parameters: they may hold the name of a figure made by the player
        page_location: location.origin + location.pathname, page_referrer: document.referrer.split("?")[0],
        allow_google_signals: false, allow_ad_personalization_signals: false,
        // only for the game, not for the other sites at this address; they end with the consent
        cookie_domain: "none", cookie_path: cookiePath(), cookie_expires: CONSENT_DAYS * 86400, cookie_update: false,
    });
    gtag("js", new Date());
    gtag("config", statsId);
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${statsId}`;
    document.head.append(script);
}
/** The folder above the game's: /Kuedro/ for /web and /webTS. */
const cookiePath = () => new URL("..", location.href).pathname;
export function track(event, params) {
    if (debug)
        console.info("[ga]", event, params);
    if (!statsOn())
        return;
    startStats();
    gtag("event", event, params);
}
/** The player's answer, or a new one: with a no, what Google kept here goes too. */
export function answerStats(answer) {
    keepConsent(answer);
    if (answer === "yes")
        startStats();
    else
        stopStats();
}
export function stopStats() {
    page[offKey] = true;
    for (const [name] of document.cookie.split("; ").map((c) => c.split("=")))
        if (/^_ga(_|$)/.test(name))
            document.cookie = `${name}=; path=${cookiePath()}; max-age=0`;
}
// the answer changed in another tab (privacy.html)
if (statsId)
    window.addEventListener("storage", () => { if (loaded && !statsOn())
        stopStats(); });
