// Stops the page with a clear message when the browser cannot draw in 3D (no WebGL).
// Imported first by app.js, viewer.js and pezzi.js: the error thrown here stops the rest of the page.
// ?nowebgl=1 shows the message on purpose (to see it, and for the tests).
export const WEBGL_MESSAGE = "Questo browser non supporta WebGL, che serve per mostrare Kuedro in 3D.";
export const WEBGL_HELP = "Prova con un browser aggiornato (Chrome, Firefox, Safari, Edge) "
    + "e controlla che l'accelerazione hardware sia attiva nelle sue impostazioni.";
/** True when a WebGL context can be made (WebGL 2, or WebGL 1 as three.js falls back to). */
export function hasWebGL() {
    if (new URLSearchParams(location.search).has("nowebgl"))
        return false;
    try {
        const c = document.createElement("canvas");
        return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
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
    throw new Error("WebGL non disponibile: Kuedro non può mostrare il 3D.");
}
