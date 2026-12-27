// «Aiuto»: where a piece can go.
import * as THREE from "../../vendor/three.module.min.js?v=7d19cf37e8";
import { countCovers, coverProblem, hintCandidates, hintFromSolution, mixedHintPiece } from "../game.js?v=7d19cf37e8";
import { pieceEdges } from "../material.js?v=7d19cf37e8";
import { $ } from "../dom.js?v=7d19cf37e8";
import { rgb } from "./looks.js?v=7d19cf37e8";
import { HINT, settings } from "./settings.js?v=7d19cf37e8";
import { S, boardKey, game, pieceLabel } from "./current-game.js?v=7d19cf37e8";
import { toast } from "./ui.js?v=7d19cf37e8";
import { cellToWorld, scene } from "./scene.js?v=7d19cf37e8";
import { pieceColor, pieceGeometry } from "./piece-look.js?v=7d19cf37e8";
import { rotQuat } from "./piece-view.js?v=7d19cf37e8";
import { viewOf } from "./views.js?v=7d19cf37e8";
import { select, trayCards } from "./selection.js?v=7d19cf37e8";
import { state } from "./state.js?v=7d19cf37e8";
import { later, provide } from "./links.js?v=7d19cf37e8";
// "Aiuto" shows where a piece can go (a see-through copy), without moving it: the player puts it there.
// Each tap shows the next place that still leads to a solution; the stored solution's place comes first.
// Level «Mista»: a piece laid out of the figure gets its place at once; with none, the first tap names a
// piece of the tray and the next one shows where it goes.
export const HINT_STEPS = 400000; // search steps to prove one place leads to a solution
export const hintMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false });
const hintEdgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
export const hintGroup = new THREE.Group();
const hintMesh = new THREE.Mesh(undefined, hintMat), hintEdges = new THREE.LineSegments(undefined, hintEdgeMat);
// the see-through copy first writes its depth (a little behind), so the edges at its back stay hidden
const hintDepth = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
hintDepth.renderOrder = 1;
hintMesh.renderOrder = 2;
hintEdges.renderOrder = 3;
hintGroup.add(hintDepth, hintMesh, hintEdges);
hintGroup.visible = false;
scene.add(hintGroup);
/** The hint going on: its piece, the board it was made for, the places found, the one shown; named: only the piece told so far (level «Mista»). */
export let hint = null;
export let hintSeq = 0; // counts the hints shown (the browser test waits on it)
export function clearHint() {
    hint = null;
    hintGroup.visible = false;
    markHintCard();
}
function markHintCard() {
    for (const c of trayCards) {
        const on = !!hint && hintGroup.visible && c.piece === hint.piece && !c.piece.onBoard;
        c.el.classList.toggle("card--hint", on);
        if (on)
            c.el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }
}
function showHint(c) {
    const p = hint.piece;
    hintMesh.geometry?.dispose();
    hintEdges.geometry?.dispose();
    const saved = p.cells;
    if (c.formIndex != null && p.forms)
        p.setCells(p.forms[c.formIndex].cells);
    const g = pieceGeometry(p.cells, p.pivot, 0);
    hintEdges.geometry = pieceEdges(p.cells, p.pivot, S, 0);
    p.setCells(saved);
    hintMesh.geometry = hintDepth.geometry = g;
    hintMat.color.copy(rgb(pieceColor(p))).lerp(new THREE.Color(1, 1, 1), 0.35);
    cellToWorld(c.pos, hintGroup.position);
    hintGroup.quaternion.copy(rotQuat[c.rot]);
    hintGroup.visible = true;
}
let hintWorker = null, hintId = 0;
/** Does putting the piece on these cells still leave a solution? true, false, or null (search too long). */
function placeWorks(piece, cells) {
    const { rows, ncol } = coverProblem(game, { piece, cells });
    const id = ++hintId;
    try {
        hintWorker ||= new Worker(new URL("../count-worker.js?v=7d19cf37e8", import.meta.url), { type: "module" });
    }
    catch {
        const r = countCovers(rows, ncol, { maxNodes: HINT_STEPS / 4, limit: 1 });
        return Promise.resolve(r.count > 0 ? true : r.complete ? false : null);
    }
    const w = hintWorker;
    return new Promise((resolve) => {
        w.onmessage = (e) => {
            if (e.data.id !== id || !e.data.done)
                return;
            resolve(e.data.count > 0 ? true : e.data.complete ? false : null);
        };
        w.onerror = () => { hintWorker = null; resolve(null); };
        w.postMessage({ id, rows, ncol, maxNodes: HINT_STEPS, limit: 1 });
    });
}
/** The piece to help with: the selected one, else the next one of the stored solution, else the first left (level «Mista»: see mixedHintPiece). */
function hintPiece() {
    if (settings.hints === HINT.mixed)
        return mixedHintPiece(game, state.selected);
    // the piece selected is the one the hint is for, always; with none, the next of the solution
    if (state.selected)
        return state.selected;
    const steps = hintFromSolution(game);
    if (steps && steps.length)
        return steps[0].piece;
    return game.pieces.find((p) => !(p.onBoard && p.state === "ok")) || null;
}
/** Level «Pezzo»: only which piece to try, not where. */
function namePiece(p, c, more = "") {
    hintSeq++;
    hintGroup.visible = false; // the shape of the hint before, if any
    const card = trayCards.find((t) => t.piece === p);
    if (p.onBoard) {
        if (state.selected !== p)
            select(p);
    }
    else if (card) {
        card.el.classList.add("card--hint");
        setTimeout(() => card.el.classList.remove("card--hint"), 3000);
        card.el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }
    toast(`Prova con ${pieceLabel(p)}${p.forms && c.formIndex != null ? " come " + p.forms[c.formIndex].name : ""}${p.onBoard ? ": spostalo" : ""}.${more}`, more ? 4000 : undefined);
}
async function nextHint() {
    if (settings.hints === HINT.none || game.solved || (hint && hint.busy))
        return;
    const p = hintPiece();
    if (!p)
        return;
    // «Mista» may help with another piece than the one in hand, which is in its place: let it go
    if (settings.hints === HINT.mixed && state.selected && state.selected !== p)
        select(null);
    const key = boardKey(p);
    if (!hint || hint.piece !== p || hint.key !== key)
        hint = { piece: p, key, cands: hintCandidates(game, p), at: -1, shown: 0, busy: false };
    const h = hint;
    if (!h.cands.length) {
        toast(`${pieceLabel(p)}: non entra più nella figura, prova a togliere un pezzo.`);
        return;
    }
    // named by the tap before: now the place found then
    if (settings.hints === HINT.mixed && h.named) {
        h.named = false;
        h.shown++;
        showPlace(h, false);
        return;
    }
    h.busy = true;
    toast("Cerco una posizione…", 4000);
    // the next place after the one shown that leads to a solution (once round the list)
    let found = null;
    for (let n = 1; n <= h.cands.length && !found; n++) {
        const i = (h.at + n) % h.cands.length;
        const ok = await placeWorks(p, h.cands[i].cells);
        if (hint !== h || boardKey(p) !== h.key) {
            if (hint === h)
                clearHint();
            return;
        } // the board changed meanwhile
        if (ok)
            found = i;
    }
    h.busy = false;
    if (found === null) {
        clearHint();
        toast(`${pieceLabel(p)}: con i pezzi messi così non c'è soluzione, prova a toglierne uno.`);
        return;
    }
    const lap = found <= h.at;
    h.at = found;
    const c = h.cands[found];
    if (settings.hints === HINT.piece) {
        namePiece(p, c);
        return;
    }
    if (settings.hints === HINT.mixed && !p.onBoard && !h.shown) {
        h.named = true;
        namePiece(p, c, " Tocca ancora «Aiuto» per vedere dove va.");
        return;
    }
    h.shown++;
    showPlace(h, lap);
}
/** Levels «Posizione» and «Metti»: the place found, shown or taken (lap: the places start over). */
function showPlace(h, lap) {
    const p = h.piece, c = h.cands[h.at];
    // a piece on the board gets selected; one in the tray stays there (its card blinks): the player picks it
    if (p.onBoard && state.selected !== p)
        select(p);
    later.history.begin(); // the form and the place given by the hint: one step to undo
    if (p.isJolly && c.formIndex != null && c.formIndex !== p.formIndex) {
        game.setJollyForm(c.formIndex);
        viewOf(p).rebuild();
    }
    showHint(c);
    hintSeq++;
    if (settings.hints === HINT.put) {
        // level "Metti": the piece goes there by itself
        p.pos = c.pos.slice();
        p.rot = c.rot;
        p.onBoard = true;
        if (state.selected !== p)
            select(p);
        game.emit();
        later.history.end();
        toast(`${pieceLabel(p)}: messo al suo posto.`);
        return;
    }
    later.history.end();
    markHintCard();
    const form = p.forms && c.formIndex != null ? ` come ${p.forms[c.formIndex].name}` : "";
    toast(lap && h.shown > 1 ? `${pieceLabel(p)}${form}: non ci sono altre posizioni, ricomincio` : `${pieceLabel(p)}${form}: posizione ${h.shown}. ${p.onBoard ? "Portalo" : "Prendilo dal vassoio e portalo"} dove vedi la sagoma.`);
}
// the hint goes away when its piece reaches it or the other pieces change
game.onChange(() => {
    if (!hint || hint.busy)
        return;
    const p = hint.piece;
    if (boardKey(p) !== hint.key) {
        clearHint();
        return;
    }
    markHintCard();
    const c = hint.cands[hint.at];
    if (c && p.onBoard && p.worldCells().map((x) => x.join()).sort().join("|") === c.cells.map((x) => x.join()).sort().join("|")) {
        hintGroup.visible = false;
        hint.doneKey = boardKey(null);
        markHintCard();
        // put where the hint said: let go, so the next «Aiuto» is for the next piece
        if (state.selected === p)
            setTimeout(() => { if (state.selected === p)
                select(null); }, 0);
        toast(`${pieceLabel(p)}: giusto!`);
    }
});
$("hint").addEventListener("click", () => nextHint());
provide({ clearHint });
