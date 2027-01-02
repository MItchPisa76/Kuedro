// Pages that have moved to an address of their own: the viewer, from /web/viewer.html to /viewer, and the admin version, from
// /web/?admin=1 to /admin (/viewerTS and /adminTS without WebGL). Whoever opens the old one (links and iframes already around)
// goes to the new one with the same parameters. Imported first by viewer.ts and app.ts: the error stops the rest of the page.
// Any other copy (web_test/, a local server) stays where it is.
/** The new address of an old one, or null. */
export function newAddress(href) {
    const url = new URL(href), [, game, page] = /\/(web|webTS)\/(viewer\.html|index\.html)?$/.exec(url.pathname) ?? [];
    if (!game)
        return null;
    const to = (name) => new URL(`../${name}${game === "web" ? "" : "TS"}/${url.search}${url.hash}`, url).href;
    if (page === "viewer.html")
        return to("viewer");
    if (!["1", "yes", "true"].includes(url.searchParams.get("admin") ?? ""))
        return null;
    // taken off as it is written: the others stay as they were
    url.search = url.search.slice(1).split("&").filter((p) => !/^admin(=|$)/.test(p)).join("&");
    return to("admin");
}
/** The game with no parameters, from its own page or from /admin (whose <base> is the game's folder, scripts/build.mjs). */
export const gameHome = () => new URL(".", document.baseURI).href;
const to = typeof location === "undefined" ? null : newAddress(location.href);
if (to) {
    location.replace(to);
    throw new Error("Questa pagina è in " + to);
}
