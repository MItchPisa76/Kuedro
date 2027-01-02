// /webTS in place of js/webgl-check.js: this version draws with the 2D canvas, so WebGL is not needed.
// The page stops with the message only if the browser cannot draw on a canvas at all. ?nowebgl=1 (which
// /web passes on when it sends a browser here) changes nothing.
export const WEBGL_MESSAGE = "Questo browser non riesce a disegnare Kuedro.";
export const WEBGL_HELP = "Prova con un browser aggiornato (Chrome, Firefox, Safari, Edge).";
/** True when the page can draw: a 2D canvas is all this version needs. */
export function hasWebGL() {
    try {
        return !!document.createElement("canvas").getContext("2d");
    }
    catch {
        return false;
    }
}
/** Covers the page with the message (inline styles, so it works on every page). */
export function showWebGLError() {
    const box = document.createElement("div");
    box.id = "webglError";
    box.setAttribute("role", "alert");
    box.style.cssText = "position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;"
        + "padding:24px;background:#ece0c8;color:#3a3226;font:16px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center";
    const card = document.createElement("div");
    card.style.cssText = "max-width:440px;background:#fffaf0;border-radius:14px;padding:22px 24px;box-shadow:0 2px 14px rgba(58,50,38,.2)";
    const title = document.createElement("h2");
    title.textContent = "Kuedro non può partire";
    title.style.cssText = "margin:0 0 10px;font-size:20px;color:#c8202f";
    const text = document.createElement("p");
    text.textContent = WEBGL_MESSAGE;
    text.style.margin = "0 0 8px";
    const help = document.createElement("p");
    help.textContent = WEBGL_HELP;
    help.style.cssText = "margin:0;font-size:14px;opacity:.8";
    card.append(title, text, help);
    box.append(card);
    document.body.append(box);
}
if (!hasWebGL()) {
    showWebGLError();
    throw new Error("Canvas non disponibile: Kuedro non può disegnare.");
}
