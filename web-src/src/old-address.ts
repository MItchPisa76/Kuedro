// The viewer has an address of its own, /viewer (/viewerTS without WebGL). Whoever opens it where it was, /web/viewer.html
// (links and iframes already around), goes there with the same parameters. Imported first by viewer.ts: the error stops the
// rest of the page. Any other copy (web_test/, a local server) stays where it is.

/** The new address of an old one, or null. */
export function newAddress(href: string): string | null {
  const url = new URL(href), [, game] = /\/(web|webTS)\/viewer\.html$/.exec(url.pathname) ?? [];
  return game ? new URL((game === "web" ? "../viewer/" : "../viewerTS/") + url.search + url.hash, url).href : null;
}

const to = typeof location === "undefined" ? null : newAddress(location.href);
if (to) {
  location.replace(to);
  throw new Error("Il viewer è in " + to);
}
