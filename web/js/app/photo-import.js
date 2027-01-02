// «Da una foto».
import { analyse, cameraFromBase, detectCells, findCorners, fitOrbit, homography, outline, overlap, pieceMask, poseCamera, project, refineFit } from "../photo.js?v=46be97f5c1";
import { countCovers, coverProblem, findLayouts, partialProblem } from "../game.js?v=46be97f5c1";
import { $, find } from "../dom.js?v=46be97f5c1";
import { msg, t } from "./language.js?v=46be97f5c1";
import { game, goal, goalLabel } from "./current-game.js?v=46be97f5c1";
import { toast } from "./ui.js?v=46be97f5c1";
import { select, setJollyPanel } from "./selection.js?v=46be97f5c1";
import { setGoalPanel } from "./goal-menu.js?v=46be97f5c1";
import { layStart, placeLayout, start } from "./restart.js?v=46be97f5c1";
import { provide } from "./links.js?v=46be97f5c1";
// photos of a real board: the cells that hold a piece, then whether a whole solution keeps them
// One photo from above per layer of the figure (a flat figure has one); a layer without a photo is a
// plain grid whose cells are marked by hand. The answer comes from one search over the whole figure:
// every piece either all on the cells built or all on the empty ones (partialProblem).
const targetKeys = new Set(game.targetCells.map((c) => c.join()));
export const layers = [...new Set(game.targetCells.map((c) => c[1]))].sort((a, b) => a - b).map((y) => {
    const cs = game.targetCells.filter((c) => c[1] === y), xs = cs.map((c) => c[0]), zs = cs.map((c) => c[2]);
    const GX = Math.min(...xs), GZ = Math.min(...zs);
    return { y, GX, GZ, GW: Math.max(...xs) - GX + 1, GH: Math.max(...zs) - GZ + 1, keys: new Set(cs.map((c) => c.join())),
        img: null, data: null, corners: [], turn: 0, real: false };
});
// Figures on more levels: photos taken at an angle ("3/4"), each with the 4 corners of the figure's base
// marked on the table; the figure is rebuilt from all of them (carve), a tap on a cube's dot corrects it.
const multi = layers.length > 1;
const allX = game.targetCells.map((c) => c[0]), allZ = game.targetCells.map((c) => c[2]);
export const BX = Math.min(...allX), BZ = Math.min(...allZ), BW = Math.max(...allX) - BX + 1, BD = Math.max(...allZ) - BZ + 1;
export const BY = layers[0].y, BH = layers[layers.length - 1].y - BY + 1;
export const BASE = [[0, 0], [BW, 0], [BW, BD], [0, BD]]; // clockwise seen from above
export const cubes = game.targetCells.map((c) => ({ key: c.join(), at: [c[0] - BX, c[1] - BY, c[2] - BZ] }));
/** The state of «Da una foto». */
export const photo = {
    auto: false, mode: (multi ? "view" : "layer"), vi: 0, views: [], at: 0,
    /** cells (keys) hidden in the photos, and the ones with a piece */
    maybe: new Set(), filled: new Set(),
    layouts: [], li: -1, drag: -1, scale: 1, verdict: "",
    /** the last check laid at least a piece: there is something to play */
    recognised: false,
    solution: null, busy: false, worker: null, seq: 0,
};
export const lay = () => layers[photo.at];
export const pc = $("photoCanvas"), pctx = pc.getContext("2d");
/** Grid size inside the four corners, as the photo sees it (a quarter turn swaps the sides). */
const quadSize = (l = lay()) => (l.turn % 2 ? [l.GH, l.GW] : [l.GW, l.GH]);
/** The board cell under the quad cell (a, b) of a layer. */
function cellOf(a, b, l = lay()) {
    const t = l.turn, [qw, qh] = quadSize(l);
    const [x, z] = t === 0 ? [a, b] : t === 1 ? [b, qw - 1 - a] : t === 2 ? [qw - 1 - a, qh - 1 - b] : [qh - 1 - b, a];
    return [l.GX + x, l.y, l.GZ + z];
}
export const view = () => photo.views[photo.vi];
/** The camera of a photo at an angle: its base corners (turned) give the base plane, then the heights. */
export function viewCamera(v) {
    const base = v.corners.map((_, i) => BASE[(i + v.turn) % 4]);
    const H = homography(base, v.corners);
    return H && cameraFromBase(H, v.img.width, v.img.height, v.fScale, [BW, BD]);
}
/** The figure from all the photos at an angle: the cubes every photo sees on the pieces' colour. */
export function rebuildFromViews() {
    const vs = photo.views.map((v) => {
        const c = viewCamera(v);
        if (v.mask === undefined)
            v.mask = pieceMask(v.data); // where the figure is (not the table around)
        return { img: v.data, mask: v.mask, project: c ? c.project : () => null, ray: c?.ray };
    });
    if (vs.length) {
        const r = analyse(vs, cubes);
        photo.filled = new Set(r.sure);
        photo.maybe = new Set(r.hull.filter((k) => !photo.filled.has(k)));
    }
    photoChanged();
    drawLayers();
    drawPhoto();
}
export function addView(url) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const k = Math.min(1, 1200 / Math.max(img.width, img.height));
            const w = Math.round(img.width * k), h = Math.round(img.height * k);
            const off = document.createElement("canvas");
            off.width = w;
            off.height = h;
            // a cut-out photo (transparent around the pieces) stands on white, not black
            const g = off.getContext("2d");
            g.fillStyle = "#fff";
            g.fillRect(0, 0, w, h);
            g.drawImage(img, 0, 0, w, h);
            // the corners start as a base seen from one of its corners, low in the picture
            photo.views.push({ img: off, data: g.getImageData(0, 0, w, h), turn: 0, fScale: 1,
                corners: [[w * 0.5, h * 0.5], [w * 0.82, h * 0.66], [w * 0.5, h * 0.86], [w * 0.18, h * 0.66]] });
            photo.vi = photo.views.length - 1;
            photo.mode = "view";
            drawLayers();
            drawPhoto();
            $("photoStatus").textContent = t("Cerco gli angoli…");
            setTimeout(() => {
                photo.auto = autoView(view());
                if (photo.auto) {
                    matchTurn(view());
                    toast(t("Angoli trovati da soli: controllali (trascina i pallini numerati)."), 4500);
                }
                rebuildFromViews();
                resolve(true);
            }, 30);
        };
        img.onerror = () => { toast(t("Non riesco ad aprire la foto.")); resolve(false); };
        img.src = url;
    });
}
function drawView() {
    const v = view(), box = pc.parentElement.getBoundingClientRect();
    const w = v.img.width, h = v.img.height;
    const k = Math.min((box.width || w) / w, (Math.max(box.height, 180) || h) / h, 2);
    photo.scale = k;
    pc.width = Math.round(w * k);
    pc.height = Math.round(h * k);
    pctx.drawImage(v.img, 0, 0, pc.width, pc.height);
    const cam = viewCamera(v);
    if (cam) {
        const P = (X, Y, Z) => { const q = cam.project([X, Y, Z]); return q && [q[0] * k, q[1] * k]; };
        // the figure's box: base, top and the uprights, to check the corners and the perspective
        pctx.strokeStyle = "rgba(240,190,50,.95)";
        pctx.lineWidth = 2;
        const edge = (a, b) => { if (a && b) {
            pctx.beginPath();
            pctx.moveTo(a[0], a[1]);
            pctx.lineTo(b[0], b[1]);
            pctx.stroke();
        } };
        for (let i = 0; i < 4; i++) {
            const [x0, z0] = BASE[i], [x1, z1] = BASE[(i + 1) % 4];
            edge(P(x0, 0, z0), P(x1, 0, z1));
            edge(P(x0, BH, z0), P(x1, BH, z1));
            edge(P(x0, 0, z0), P(x0, BH, z0));
        }
        // a dot in each cube of the figure: green where a piece is
        for (const c of cubes) {
            const q = P(c.at[0] + 0.5, c.at[1] + 0.5, c.at[2] + 0.5);
            if (!q)
                continue;
            const st = photo.filled.has(c.key) ? 2 : photo.maybe.has(c.key) ? 1 : 0;
            pctx.beginPath();
            pctx.arc(q[0], q[1], st ? 5 : 2.5, 0, 2 * Math.PI);
            if (st) {
                pctx.fillStyle = st === 2 ? "rgba(70,220,120,.95)" : "rgba(240,190,50,.95)";
                pctx.fill();
                pctx.strokeStyle = "#fff";
                pctx.lineWidth = 1;
                pctx.stroke();
            }
            else {
                pctx.fillStyle = "rgba(255,255,255,.7)";
                pctx.fill();
            }
        }
    }
    v.corners.forEach(([x, y], i) => {
        pctx.beginPath();
        pctx.arc(x * k, y * k, 11, 0, 2 * Math.PI);
        pctx.fillStyle = "#3f8f5a";
        pctx.fill();
        pctx.lineWidth = 3;
        pctx.strokeStyle = "#fff";
        pctx.stroke();
        pctx.fillStyle = "#fff";
        pctx.font = "bold 12px system-ui";
        pctx.textAlign = "center";
        pctx.fillText(String(i + 1), x * k, y * k + 4);
    });
    $("photoFocal").value = String(v.fScale);
    photoStatus();
}
/** Anything marked changed: the last answer no longer holds. */
export function photoChanged() {
    photo.layouts = [];
    photo.li = -1;
    photo.verdict = "";
    photo.solution = null;
    photo.recognised = false;
    if (photo.worker) {
        photo.worker.terminate();
        photo.worker = null;
        photo.busy = false;
    }
}
/** A layer with no photo: a plain grid to mark by hand. */
export function blankLayer(l) {
    const [qw, qh] = quadSize(l), w = 640, h = Math.round((w * qh) / qw);
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const g = off.getContext("2d");
    g.fillStyle = "#e9dfc9";
    g.fillRect(0, 0, w, h);
    l.img = off;
    l.data = null;
    l.real = false;
    const m = 0.04;
    l.corners = [[w * m, h * m], [w * (1 - m), h * m], [w * (1 - m), h * (1 - m)], [w * m, h * (1 - m)]];
}
export function setPhotoPanel(open) {
    if (open) {
        setGoalPanel(false);
        setJollyPanel(false);
        $("settingsPanel").classList.add("hidden");
        $("previewPanel").classList.add("hidden");
        select(null);
    }
    $("photoPanel").classList.toggle("hidden", !open);
    find(document, ".cambar").classList.toggle("hidden", open);
    if (open) {
        if (!multi && !lay().img)
            blankLayer(lay());
        drawLayers();
        drawPhoto();
    }
}
if (multi) {
    $("photoHelp").textContent = t("Figura su più livelli: fotografala di tre quarti, da 2 o 3 angoli diversi. In ogni foto porta i 4 pallini sugli angoli della base della figura, sul tavolo, in senso orario visti dall'alto: il riquadro giallo deve coincidere con la figura («Prospettiva» lo regola), i pallini verdi sono i cubetti con un pezzo. Tocca un pallino per correggere il suo cubetto (vuoto → con un pezzo → nascosto). Poi «Controlla» e «▶ Gioca con questi pezzi».");
    $("photoPick").textContent = t("Aggiungi foto 3/4");
}
$("photoGoal").textContent = goalLabel(goal);
$("photoBtn").addEventListener("click", () => setPhotoPanel(true));
$("photoChangeGoal").addEventListener("click", () => setGoalPanel(true));
$("photoClose").addEventListener("click", () => setPhotoPanel(false));
$("photoPick").addEventListener("click", () => $("photoFile").click());
$("photoFile").addEventListener("change", () => {
    const f = $("photoFile").files?.[0];
    if (f)
        (multi ? addView : loadPhoto)(URL.createObjectURL(f));
    $("photoFile").value = "";
});
/** The layer tabs (figures with more than one layer): each with the cells marked on it. */
export function drawLayers() {
    const vbox = $("photoViews");
    vbox.classList.toggle("hidden", !photo.views.length);
    vbox.innerHTML = "";
    photo.views.forEach((v, i) => {
        const b = document.createElement("button");
        b.className = "btn btn--small" + (photo.mode === "view" && i === photo.vi ? " btn--on" : "");
        b.textContent = t("📷 Foto {n}", { n: i + 1 });
        b.addEventListener("click", () => { photo.mode = "view"; photo.vi = i; drawLayers(); drawPhoto(); });
        vbox.appendChild(b);
    });
    const none = multi && !view(); // a figure on more levels before its first photo
    $("photoInvert").classList.toggle("hidden", multi);
    for (const id of ["photoTurn", "photoDetect", "photoReset"])
        $(id).classList.toggle("hidden", none);
    $("photoFocalRow").classList.toggle("hidden", !(multi && view()));
    $("photoReset").textContent = multi ? t("Togli foto") : t("Pulisci");
    $("photoLayers").classList.add("hidden");
}
/** A figure on more levels with no photo yet: what to do. */
function drawNoView() {
    const box = pc.parentElement.getBoundingClientRect(), w = Math.max(240, Math.round(box.width || 480)), h = Math.round(w * 0.5);
    photo.scale = 1;
    pc.width = w;
    pc.height = h;
    pctx.fillStyle = "#e9dfc9";
    pctx.fillRect(0, 0, w, h);
    pctx.fillStyle = "#6b5a44";
    pctx.font = "15px system-ui";
    pctx.textAlign = "center";
    pctx.fillText(t("Aggiungi una foto di tre quarti della figura"), w / 2, h / 2 - 6);
    pctx.fillText(t("(meglio 2 o 3, da angoli diversi)"), w / 2, h / 2 + 16);
    photoStatus();
}
export function loadPhoto(url) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            // kept at most 1200 pixels across, for sampling
            const l = lay(), k = Math.min(1, 1200 / Math.max(img.width, img.height));
            const w = Math.round(img.width * k), h = Math.round(img.height * k);
            const off = document.createElement("canvas");
            off.width = w;
            off.height = h;
            // a cut-out photo (transparent around the pieces) stands on white, not black
            const g = off.getContext("2d");
            g.fillStyle = "#fff";
            g.fillRect(0, 0, w, h);
            g.drawImage(img, 0, 0, w, h);
            l.img = off;
            l.real = true;
            l.data = g.getImageData(0, 0, w, h);
            // the corners start a little inside the picture, in the shape of the layer
            const [qw, qh] = quadSize(l), ar = qw / qh;
            let bw = w * 0.76, bh = bw / ar;
            if (bh > h * 0.76) {
                bh = h * 0.76;
                bw = bh * ar;
            }
            const x0 = (w - bw) / 2, y0 = (h - bh) / 2;
            l.corners = [[x0, y0], [x0 + bw, y0], [x0 + bw, y0 + bh], [x0, y0 + bh]];
            $("photoStatus").textContent = t("Cerco gli angoli…");
            setTimeout(() => {
                photo.auto = autoLayer(l);
                if (photo.auto)
                    toast(t("Angoli trovati da soli: controllali (trascina i pallini numerati)."), 4500);
                detectPhoto();
                resolve(true);
            }, 30);
        };
        img.onerror = () => { toast(t("Non riesco ad aprire la foto.")); resolve(false); };
        img.src = url;
    });
}
const quadH = (l = lay()) => homography([[0, 0], [1, 0], [1, 1], [0, 1]], l.corners);
/**
 * The corners found by themselves on a photo from above: a first guess from the outline of the
 * pieces, then moved (and the grid turned) until the figure's cells cover the pieces' patch best.
 */
function autoLayer(l) {
    const data = l.data;
    const full = l.keys.size === l.GW * l.GH;
    const found = findCorners(data, "top", full);
    if (!found)
        return false;
    const m = pieceMask(data, 160);
    if (!m) {
        l.corners = found;
        return true;
    }
    const d = 0.02 * Math.max(data.width, data.height);
    let best = null;
    for (const t of full ? [l.turn] : [0, 1, 2, 3]) {
        const polysOf = (x) => {
            const tmp = { ...l, corners: [[x[0], x[1]], [x[2], x[3]], [x[4], x[5]], [x[6], x[7]]], turn: t };
            const H = quadH(tmp), [qw, qh] = quadSize(tmp);
            if (!H)
                return null;
            const out = [];
            for (let a = 0; a < qw; a++)
                for (let b = 0; b < qh; b++)
                    if (l.keys.has(cellOf(a, b, tmp).join()))
                        out.push([[a / qw, b / qh], [(a + 1) / qw, b / qh], [(a + 1) / qw, (b + 1) / qh], [a / qw, (b + 1) / qh]].map((q) => project(H, q)));
            return out;
        };
        const r = refineFit(m, polysOf, found.flat(), new Array(8).fill(d));
        if (!best || r.score > best.score)
            best = { ...r, t };
    }
    const x = best.x;
    l.corners = [[x[0], x[1]], [x[2], x[3]], [x[4], x[5]], [x[6], x[7]]];
    l.turn = best.t;
    return true;
}
/** A base as a photo may show it: convex, no side much shorter than the others. */
function fairQuad(q) {
    let sign = 0;
    const sides = [];
    for (let i = 0; i < 4; i++) {
        const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
        const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (!sign)
            sign = Math.sign(cr);
        else if (Math.sign(cr) !== sign)
            return false;
        sides.push(Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    return Math.min(...sides) > 0.25 * Math.max(...sides);
}
// the 8 corners of each cube of the figure, for drawing its outline on a photo
export const cubeCorners = cubes.map((c) => [0, 1].flatMap((dx) => [0, 1].flatMap((dy) => [0, 1].map((dz) => [c.at[0] + dx, c.at[1] + dy, c.at[2] + dz]))));
/**
 * The corners found by themselves on a photo at an angle: a first guess from the outline, then for
 * each turn of the base the camera moved until the figure's cubes cover the pieces' patch best.
 */
function autoView(v) {
    // first the camera searched around the figure (it also works on a figure built only in part)
    const mo = pieceMask(v.data, 120);
    const fo = mo && fitOrbit(v.data, mo, cubes.map((c) => c.at), [BW, BH, BD]);
    if (fo) {
        const cs = BASE.map(([X, Z]) => fo.camera.project([X, 0, Z]));
        if (cs.every(Boolean) && fairQuad(cs)) {
            v.corners = cs;
            v.turn = 0;
            // a figure all built: its whole box fits the patch, and that fit is the finer one
            const r = boxFit(mo, cs, 0, v.data.width, v.data.height);
            if (r && r.score > 0.95)
                v.corners = [[r.x[0], r.x[1]], [r.x[2], r.x[3]], [r.x[4], r.x[5]], [r.x[6], r.x[7]]];
            return true;
        }
    }
    return autoViewBox(v);
}
/** The polygons of all the figure's cubes for base corners x (8 numbers) in turn t, or null. */
function boxPolys(x, t, W, Hh) {
    const base = [0, 1, 2, 3].map((i) => BASE[(i + t) % 4]);
    const q4 = [[x[0], x[1]], [x[2], x[3]], [x[4], x[5]], [x[6], x[7]]];
    if (!fairQuad(q4))
        return null;
    const H = homography(base, q4);
    const c = H && cameraFromBase(H, W, Hh, 1, [BW, BD], true);
    // a phone's lens: no wider than about 100 degrees across the longer side
    if (!c || c.f < 0.4 * Math.max(W, Hh))
        return null;
    const out = [];
    for (const cs of cubeCorners) {
        const q = cs.map(c.project);
        if (q.some((p) => !p))
            return null;
        out.push(outline(q));
    }
    return out;
}
/** Base corners moved from a start until the whole box covers the patch best. */
function boxFit(m, start, t, W, Hh) {
    const polysOf = (x) => boxPolys(x, t, W, Hh), d = 0.015 * Math.max(W, Hh);
    if (!polysOf(start.flat()))
        return null;
    let r = refineFit(m, polysOf, start.flat(), new Array(8).fill(d / 2), 200);
    r = refineFit(m, polysOf, r.x, new Array(8).fill(d / 6), 150);
    return r;
}
// the quarter turns that leave the figure as it is: a photo of it cannot tell them apart
const sameTurns = [0, 1, 2, 3].filter((t) => {
    if (t % 2 && BW !== BD)
        return false;
    const keys = new Set(cubes.map((c) => c.at.join()));
    return cubes.every(({ at: [x, y, z] }) => {
        let [a, b] = [x, z];
        for (let i = 0; i < t; i++)
            [a, b] = [BD - 1 - b, a];
        return keys.has([a, y, b].join());
    });
});
/**
 * Which of those turns a new photo is in, next to the others: the one where all the photos agree
 * best (the figure carved from all of them covers each photo's pieces most).
 */
function matchTurn(v) {
    if (photo.views.length < 2 || sameTurns.length < 2)
        return;
    let best = null;
    for (const t of sameTurns) {
        v.turn = t;
        const vs = photo.views.map((w) => {
            const c = viewCamera(w);
            if (w.mask === undefined)
                w.mask = pieceMask(w.data);
            return { img: w.data, mask: w.mask, project: c ? c.project : () => null, ray: c?.ray, c };
        });
        const hull = new Set(analyse(vs, cubes).hull);
        let sc = 0;
        for (const w of vs) {
            if (!w.c || !w.mask)
                continue;
            const polys = [], cam = w.c;
            cubes.forEach((c, i) => { if (hull.has(c.key)) {
                const q = cubeCorners[i].map(cam.project);
                if (q.every(Boolean))
                    polys.push(outline(q));
            } });
            sc += polys.length ? overlap(w.mask, polys) : 0;
        }
        if (!best || sc > best.sc + 1e-6)
            best = { t, sc };
    }
    v.turn = best.t;
}
/** The older search, from the outline of the whole box: when the camera search finds nothing. */
function autoViewBox(v) {
    const guesses = findCorners(v.data, "angle", true, [BW, BD, BH], true);
    if (!guesses)
        return false;
    v.corners = guesses[0];
    const m = pieceMask(v.data, 120);
    if (!m)
        return true;
    // each guess and turn scored as it starts, the best refined: the 8 numbers of the corners moved,
    // with the camera they give (as the photo will use it)
    const W = v.data.width, Hh = v.data.height, d = 0.015 * Math.max(W, Hh);
    const tries = [];
    for (const g of guesses)
        for (let t = 0; t < 4; t++) {
            const polysOf = (x) => boxPolys(x, t, W, Hh);
            const p0 = polysOf(g.flat());
            tries.push({ t, g, polysOf, start: p0 ? overlap(m, p0) : 0 });
        }
    let best = null;
    for (const tr of tries.sort((a2, b2) => b2.start - a2.start).slice(0, 4)) {
        let r = refineFit(m, tr.polysOf, tr.g.flat(), new Array(8).fill(d), 260);
        r = refineFit(m, tr.polysOf, r.x, new Array(8).fill(d / 3), 200); // again, from there, with smaller steps
        if (!best || r.score > best.score)
            best = { ...r, t: tr.t };
    }
    if (!best || best.score <= 0)
        return autoViewPose(v, guesses, m);
    const x = best.x;
    v.corners = [[x[0], x[1]], [x[2], x[3]], [x[4], x[5]], [x[6], x[7]]];
    v.turn = best.t;
    return true;
}
/**
 * When no corners near the guesses give a camera above the table at once (a photo from low down, or
 * from far away): the camera itself is moved (found once with the search), then its base corners.
 */
function autoViewPose(v, guesses, m) {
    let best = null;
    for (const g of guesses)
        for (let t = 0; t < 4; t++) {
            v.corners = g;
            v.turn = t;
            const c = viewCamera(v);
            if (!c)
                continue;
            const polysOf = (x) => {
                const P = poseCamera(c.pose, x, v.data.width, v.data.height), out = [];
                for (const cs of cubeCorners) {
                    const q = cs.map(P);
                    if (q.some((p) => !p))
                        return null;
                    out.push(outline(q));
                }
                return out;
            };
            const p0 = polysOf([0, 0, 0, 0, 0, 0, 0]), s0 = p0 ? overlap(m, p0) : 0;
            if (!best || s0 > best.s0)
                best = { s0, polysOf, pose: c.pose, t, g };
        }
    if (!best) {
        v.corners = guesses[0];
        v.turn = 0;
        return true;
    }
    let r = refineFit(m, best.polysOf, [0, 0, 0, 0, 0, 0, 0], [0.04, 0.04, 0.04, 0.02, 0.02, 0.02, 0.15], 260);
    r = refineFit(m, best.polysOf, r.x, [0.02, 0.02, 0.02, 0.01, 0.01, 0.01, 0.08], 200);
    const P = poseCamera(best.pose, r.x, v.data.width, v.data.height);
    const turn = best.t;
    const cs = [0, 1, 2, 3].map((i) => { const [X, Z] = BASE[(i + turn) % 4]; return P([X, 0, Z]); });
    if (cs.every(Boolean)) {
        v.corners = cs;
        v.turn = best.t;
    }
    else {
        v.corners = best.g;
        v.turn = best.t;
    }
    return true;
}
/** Which cells of this layer hold a piece: each cell's colour, split in two groups. */
export function detectPhoto() {
    const l = lay();
    if (!l.data) {
        drawPhoto();
        return;
    }
    const H = quadH(l), [qw, qh] = quadSize(l);
    const { cells, on } = detectCells(l.data, H, qw, qh, (a, b) => l.keys.has(cellOf(a, b, l).join()));
    for (const k of l.keys)
        photo.filled.delete(k);
    cells.forEach(([a, b], i) => { if (on[i])
        photo.filled.add(cellOf(a, b, l).join()); });
    photoChanged();
    drawLayers();
    drawPhoto();
}
export function drawPhoto() {
    if (multi) {
        if (view())
            drawView();
        else
            drawNoView();
        return;
    }
    const l = lay();
    if (!l.img)
        blankLayer(l);
    const img = l.img, box = pc.parentElement.getBoundingClientRect();
    const w = img.width, h = img.height;
    const k = Math.min((box.width || w) / w, (Math.max(box.height, 180) || h) / h, 2);
    photo.scale = k;
    pc.width = Math.round(w * k);
    pc.height = Math.round(h * k);
    pctx.drawImage(img, 0, 0, pc.width, pc.height);
    const H = quadH(l), [qw, qh] = quadSize(l);
    const P = (u, v) => project(H, [u, v]).map((t) => t * k);
    for (let a = 0; a < qw; a++)
        for (let b = 0; b < qh; b++) {
            const c = cellOf(a, b, l).join();
            if (!l.keys.has(c))
                continue;
            const q = [P(a / qw, b / qh), P((a + 1) / qw, b / qh), P((a + 1) / qw, (b + 1) / qh), P(a / qw, (b + 1) / qh)];
            pctx.beginPath();
            pctx.moveTo(q[0][0], q[0][1]);
            for (const p of q.slice(1))
                pctx.lineTo(p[0], p[1]);
            pctx.closePath();
            if (photo.filled.has(c)) {
                pctx.fillStyle = "rgba(70, 200, 110, 0.5)";
                pctx.fill();
            }
            else if (photo.maybe.has(c)) {
                pctx.fillStyle = "rgba(240, 190, 50, 0.5)";
                pctx.fill();
            }
            pctx.strokeStyle = l.real ? "rgba(255,255,255,.8)" : "rgba(90,70,50,.55)";
            pctx.lineWidth = 1;
            pctx.stroke();
        }
    // the first row of the layer is marked, to tell how the grid is turned
    pctx.lineWidth = 4;
    pctx.strokeStyle = "#f0be32";
    const [r0, r1] = l.turn === 0 ? [[0, 0], [1, 0]] : l.turn === 1 ? [[0, 1], [0, 0]] : l.turn === 2 ? [[1, 1], [0, 1]] : [[1, 0], [1, 1]];
    const [a0, a1] = [P(r0[0], r0[1]), P(r1[0], r1[1])];
    pctx.beginPath();
    pctx.moveTo(a0[0], a0[1]);
    pctx.lineTo(a1[0], a1[1]);
    pctx.stroke();
    if (l.real)
        l.corners.forEach(([x, y], i) => {
            pctx.beginPath();
            pctx.arc(x * k, y * k, 11, 0, 2 * Math.PI);
            pctx.fillStyle = "#3f8f5a";
            pctx.fill();
            pctx.lineWidth = 3;
            pctx.strokeStyle = "#fff";
            pctx.stroke();
            pctx.fillStyle = "#fff";
            pctx.font = "bold 12px system-ui";
            pctx.textAlign = "center";
            pctx.fillText(String(i + 1), x * k, y * k + 4);
        });
    photoStatus();
}
const VERDICT = {
    yes: msg("Sì: c'è una soluzione che tiene i pezzi come nella foto"),
    yesIf: msg("Sì, se i cubetti nascosti sono come nella soluzione: quelli che servono pieni sono sul tavolo"),
    no: msg("No: con i pezzi messi così la figura non si può completare"),
    cells: msg("Le caselle segnate non si coprono con i pezzi: controlla le caselle"),
    unknown: msg("Non lo so: la ricerca è troppo lunga"),
    busy: msg("Cerco una soluzione…"),
};
function photoStatus() {
    const n = photo.filled.size, nm = photo.maybe.size;
    const odd = !nm && n % 5 && n % 5 !== 4 ? " " + t("(i pezzi hanno 5 caselle, il quadrato 4: forse ne manca qualcuna)") : "";
    const hidden = nm ? " · " + t("nascosti (gialli, pieni o vuoti): {n}", { n: nm }) : "";
    const many = photo.layouts.length > 1 && photo.li >= 0 ? " · " + t("disposizione {i} di {n}", { i: photo.li + 1, n: photo.layouts.length + (photo.layouts.length >= 60 ? "+" : "") }) : "";
    const v = photo.verdict === "yes" && nm ? "yesIf" : photo.verdict;
    $("photoStatus").textContent = `${multi ? t("Cubetti con un pezzo: {n}", { n }) : t("Caselle con un pezzo: {n}", { n })}${hidden}${odd}${v ? " · " + t(VERDICT[v]) : ""}${many}`;
    $("photoStatus").dataset.verdict = photo.verdict;
    $("photoNext").classList.toggle("hidden", photo.layouts.length < 2);
    $("photoSolve").classList.toggle("hidden", !photo.solution);
    $("photoBuild").disabled = photo.busy;
    // it checks by itself what was not checked yet; nothing seen, or an answer with no piece in it: nothing to play
    $("photoPlay").disabled = photo.busy || !n || (!!photo.verdict && !photo.recognised);
}
// on a photo the corners are dragged; a tap on a cell turns it on or off
pc.addEventListener("pointerdown", (e) => {
    if (photo.mode === "view" && view()) {
        const v = view(), r = pc.getBoundingClientRect(), x = (e.clientX - r.left) / photo.scale, y = (e.clientY - r.top) / photo.scale;
        const near = v.corners.findIndex(([cx, cy]) => Math.hypot(cx - x, cy - y) * photo.scale < 26);
        if (near >= 0) {
            photo.drag = near;
            photo.auto = false;
            pc.setPointerCapture(e.pointerId);
            return;
        }
        const k = cubeAt(v, x, y);
        if (k) {
            cycleCube(k);
            drawPhoto();
        }
        return;
    }
    if (multi)
        return;
    const l = lay();
    if (!l.img)
        return;
    const r = pc.getBoundingClientRect(), x = (e.clientX - r.left) / photo.scale, y = (e.clientY - r.top) / photo.scale;
    const near = l.real ? l.corners.findIndex(([cx, cy]) => Math.hypot(cx - x, cy - y) * photo.scale < 26) : -1;
    if (near >= 0) {
        photo.drag = near;
        photo.auto = false;
        pc.setPointerCapture(e.pointerId);
        return;
    }
    const back = homography(l.corners, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const [u, v] = project(back, [x, y]), [qw, qh] = quadSize(l);
    if (u < 0 || v < 0 || u >= 1 || v >= 1)
        return;
    const c = cellOf(Math.floor(u * qw), Math.floor(v * qh), l).join();
    if (!l.keys.has(c))
        return;
    if (photo.filled.has(c)) {
        photo.filled.delete(c);
        if (multi)
            photo.maybe.add(c);
    }
    else if (photo.maybe.has(c))
        photo.maybe.delete(c);
    else
        photo.filled.add(c);
    photoChanged();
    drawLayers();
    drawPhoto();
});
pc.addEventListener("pointermove", (e) => {
    if (photo.drag < 0)
        return;
    if (photo.mode === "view" && view()) {
        const v = view(), r = pc.getBoundingClientRect();
        v.corners[photo.drag] = [Math.min(v.img.width, Math.max(0, (e.clientX - r.left) / photo.scale)), Math.min(v.img.height, Math.max(0, (e.clientY - r.top) / photo.scale))];
        drawPhoto();
        return;
    }
    const l = lay(), r = pc.getBoundingClientRect(), img = l.img;
    l.corners[photo.drag] = [Math.min(img.width, Math.max(0, (e.clientX - r.left) / photo.scale)), Math.min(img.height, Math.max(0, (e.clientY - r.top) / photo.scale))];
    drawPhoto();
});
/** The cube whose dot is under (x, y) in the photo (in its pixels), the one nearest the camera. */
export function cubeAt(v, x, y) {
    const cam = viewCamera(v);
    if (!cam)
        return null;
    let best = null;
    for (const c of cubes) {
        const C = [c.at[0] + 0.5, c.at[1] + 0.5, c.at[2] + 0.5], q = cam.project(C);
        if (!q || Math.hypot(q[0] - x, q[1] - y) * photo.scale > 14)
            continue;
        const d = Math.hypot(...C.map((t, i) => t - cam.ray(q[0], q[1]).from[i]));
        if (!best || d < best.d)
            best = { key: c.key, d };
    }
    return best && best.key;
}
/** A cube corrected by hand: empty -> with a piece -> hidden -> empty. */
function cycleCube(k) {
    if (photo.filled.has(k)) {
        photo.filled.delete(k);
        photo.maybe.add(k);
    }
    else if (photo.maybe.has(k))
        photo.maybe.delete(k);
    else
        photo.filled.add(k);
    photoChanged();
}
const endCorner = () => { if (photo.drag >= 0) {
    photo.drag = -1;
    if (photo.mode === "view")
        rebuildFromViews();
    else
        detectPhoto();
} };
pc.addEventListener("pointerup", endCorner);
pc.addEventListener("pointercancel", endCorner);
$("photoTurn").addEventListener("click", () => {
    const v = view();
    if (photo.mode === "view" && v) {
        v.turn = (v.turn + 1) % 4;
        rebuildFromViews();
        return;
    }
    const l = lay();
    l.turn = (l.turn + 1) % 4;
    if (!l.real)
        blankLayer(l);
    detectPhoto();
});
$("photoInvert").addEventListener("click", () => {
    for (const k of lay().keys)
        if (photo.filled.has(k))
            photo.filled.delete(k);
        else
            photo.filled.add(k);
    photoChanged();
    drawLayers();
    drawPhoto();
});
$("photoDetect").addEventListener("click", () => (photo.mode === "view" ? rebuildFromViews() : detectPhoto()));
$("photoFocal").addEventListener("input", () => { const v = view(); if (v) {
    v.fScale = Number($("photoFocal").value);
    drawPhoto();
} });
$("photoFocal").addEventListener("change", () => { if (view())
    rebuildFromViews(); });
$("photoReset").addEventListener("click", () => {
    if (multi) {
        if (!view())
            return;
        photo.views.splice(photo.vi, 1);
        photo.vi = Math.max(0, photo.vi - 1);
        if (!photo.views.length) {
            photo.filled.clear();
            photo.maybe.clear();
        }
        rebuildFromViews();
        return;
    }
    for (const k of lay().keys) {
        photo.filled.delete(k);
        photo.maybe.delete(k);
    }
    blankLayer(lay());
    photoChanged();
    drawLayers();
    drawPhoto();
});
/** One search: a whole solution keeping what was built, in a worker; the answer and a layout shown. */
export function checkPhoto() {
    if (photo.busy)
        return Promise.resolve(photo.verdict);
    const cells = [...photo.filled].map((k) => k.split(",").map(Number));
    photoChanged();
    const maybe = [...photo.maybe].map((k) => k.split(",").map(Number));
    photo.layouts = maybe.length ? [] : findLayouts(game, cells, { limit: 60 }).layouts;
    if (!maybe.length && !photo.layouts.length && cells.length) {
        photo.verdict = "cells";
        photoStatus();
        return Promise.resolve("cells");
    }
    const { rows, ncol, meta } = partialProblem(game, cells, maybe);
    const id = ++photo.seq;
    photo.busy = true;
    photo.verdict = "busy";
    photoStatus();
    const done = (count, complete, first) => {
        if (id !== photo.seq)
            return photo.verdict;
        photo.busy = false;
        if (photo.worker) {
            photo.worker.terminate();
            photo.worker = null;
        }
        if (count > 0) {
            photo.verdict = "yes";
            photo.solution = (first ?? []).map((i) => ({ ...meta[i], piece: game.pieces[meta[i].pi] }));
            layStart(photo.solution.filter((s) => s.built), false);
        }
        else {
            photo.verdict = complete ? "no" : "unknown";
            photo.li = 0;
            layStart(photo.layouts[0] || [], false);
        }
        photo.recognised = start.steps.length > 0;
        photoStatus();
        goalImported();
        return photo.verdict;
    };
    return new Promise((resolve) => {
        try {
            const w = (photo.worker = new Worker(new URL("../count-worker.js?v=46be97f5c1", import.meta.url), { type: "module" }));
            w.onmessage = (e) => { if (e.data.done)
                resolve(done(e.data.count, e.data.complete, e.data.first)); };
            w.onerror = () => { photo.worker = null; resolve(done(0, false, null)); };
            w.postMessage({ id, rows, ncol, maxNodes: 8000000, limit: 1, keep: true });
        }
        catch {
            const r = countCovers(rows, ncol, { maxNodes: 500000, limit: 1, keep: true });
            resolve(done(r.count, r.complete, r.first));
        }
    });
}
$("photoBuild").addEventListener("click", () => checkPhoto());
/** The pieces the photos show (as «Controlla» laid them), the rest in the tray: the game goes on from there. */
export function startPlay() {
    setPhotoPanel(false);
    setGoalPanel(false);
    const n = game.pieces.filter((p) => p.onBoard).length;
    if (photo.verdict && photo.verdict !== "busy") {
        const v = t(VERDICT[photo.verdict === "yes" && photo.maybe.size ? "yesIf" : photo.verdict]);
        toast(`${n === 1 ? t("1 pezzo dal gioco vero sul tavolo.") : t("{n} pezzi dal gioco vero sul tavolo.", { n })} ${v}.`, 5000);
    }
}
async function playFromPhoto() {
    if (photo.busy)
        return;
    // not checked since the last change: check first (it lays the pieces seen)
    if (!photo.verdict || photo.verdict === "busy")
        await checkPhoto();
    if (photo.verdict === "cells") {
        photoStatus();
        return;
    } // cells no piece covers: to be corrected first
    if (photo.recognised)
        startPlay();
}
$("photoPlay").addEventListener("click", () => playFromPhoto());
/** Under the figures: what was imported from the photos. «Gioca» goes on from there: only once pieces were recognised. */
export function goalImported() {
    const play = $("goalPlay");
    play.disabled = !photo.recognised;
    play.title = photo.recognised ? t("Gioca con i pezzi riconosciuti nelle foto") : t("Si accende quando i pezzi sono riconosciuti dalle foto");
    const el = $("goalImported"), n = game.pieces.filter((p) => p.onBoard).length;
    const v = photo.verdict && photo.verdict !== "busy" ? t(VERDICT[photo.verdict === "yes" && photo.maybe.size ? "yesIf" : photo.verdict]) : "";
    el.textContent = v ? `${n === 1 ? t("Dalle foto: 1 pezzo") : t("Dalle foto: {n} pezzi", { n })} · ${v}`
        : t("«Gioca» si accende quando i pezzi sono riconosciuti dalle foto. Senza foto: «Sfida», o ✕ per giocare libero.");
}
// the other ways the pieces may lie on the cells built (all the same colour on the real board)
$("photoNext").addEventListener("click", () => {
    if (photo.layouts.length < 2)
        return;
    photo.li = (photo.li + 1) % photo.layouts.length;
    layStart(photo.layouts[photo.li], false);
    const { rows, ncol } = coverProblem(game);
    const r = countCovers(rows, ncol, { maxNodes: 300000, limit: 1 });
    setPhotoPanel(false);
    const which = { i: photo.li + 1, n: photo.layouts.length };
    toast(r.count > 0 ? t("Disposizione {i} di {n}: si può completare.", which) : r.complete ? t("Disposizione {i} di {n}: così non si può completare.", which) : t("Disposizione {i} di {n}: completabile: non so.", which), 4500);
    photoStatus();
});
$("photoSolve").addEventListener("click", () => {
    if (!photo.solution)
        return;
    placeLayout(photo.solution);
    setPhotoPanel(false);
    toast(t("La soluzione completa: i pezzi nuovi sono quelli che mancavano."), 4500);
});
window.addEventListener("resize", () => { if (!$("photoPanel").classList.contains("hidden"))
    drawPhoto(); });
provide({ goalImported, setPhotoPanel, startPlay });
