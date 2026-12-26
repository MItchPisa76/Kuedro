"use strict";
// Puts the Kuedro 3D viewers in any HTML page. Add, where the view should go:
//   <div data-kuedro="viewer" data-goal="Cube4x4x4" data-id="123" data-color="multi" data-ui="0"
//        data-width="640" data-height="480"></div>
//   <script src="https://mitchpisa76.github.io/Kuedro/web/js/embed.js" defer></script>
// data-kuedro: "viewer" (a solution, /viewer) or "pezzi" (the pieces, pezzi.html). Every other
// data-… is an option of that page's address (goal, id, piece, explode, hide, color, spin, yaw, pitch,
// zoom, bg, ui, db, dbkey); data-width / data-height the size (a number is in pixels, or any CSS size).
(() => {
    const me = document.currentScript;
    const base = new URL("..", me ? me.src : location.href).href; // the folder of the pages
    // the solutions have their own address next to the game's (old-address.ts); a copy elsewhere uses its own page
    const viewer = base.endsWith("/web/") ? "../viewer/" : base.endsWith("/webTS/") ? "../viewerTS/" : "viewer.html";
    const PAGES = { viewer, pezzi: "pezzi.html", pieces: "pezzi.html" };
    const size = (v, d) => (v == null || v === "" ? d : /^\d+$/.test(v) ? v + "px" : v);
    function mount(el) {
        if (el.dataset.kuedroDone)
            return;
        el.dataset.kuedroDone = "1";
        const page = PAGES[el.dataset.kuedro ?? ""] || viewer;
        const q = new URLSearchParams();
        for (const [k, v] of Object.entries(el.dataset)) {
            if (["kuedro", "kuedroDone", "width", "height"].includes(k))
                continue;
            q.set(k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()), v ?? "");
        }
        if (!q.has("ui"))
            q.set("ui", "0");
        const f = document.createElement("iframe");
        f.src = new URL(page + "?" + q, base).href;
        f.title = "Kuedro 3D";
        f.loading = "lazy";
        f.allowFullscreen = true;
        f.style.cssText = `border:0;display:block;width:${size(el.dataset.width, "100%")};height:${size(el.dataset.height, "480px")};max-width:100%`;
        el.replaceChildren(f);
    }
    const all = () => document.querySelectorAll("[data-kuedro]").forEach(mount);
    if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", all);
    else
        all();
    window.KuedroEmbed = { mount: all };
})();
