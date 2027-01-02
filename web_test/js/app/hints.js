// «Aiuto»: where a piece can go.
import * as THREE from "../../vendor/three.module.min.js?v=83e40ea204";
import { countCovers, coverProblem, hintCandidates, hintFromSolution, mixedHintPiece, storedPlaces } from "../game.js?v=83e40ea204";
import { placesInDatabase } from "../hint-places.js?v=83e40ea204";
import { pieceEdges } from "../material.js?v=83e40ea204";
import { $ } from "../dom.js?v=83e40ea204";
import { t } from "./language.js?v=83e40ea204";
import { rgb } from "./looks.js?v=83e40ea204";
import { HINT, settings } from "./settings.js?v=83e40ea204";
import { S, boardKey, game, pieceLabel, sourcesOn } from "./current-game.js?v=83e40ea204";
import { toast } from "./ui.js?v=83e40ea204";
import { cellToWorld, scene } from "./scene.js?v=83e40ea204";
import { pieceColor, pieceGeometry } from "./piece-look.js?v=83e40ea204";
import { rotQuat } from "./piece-view.js?v=83e40ea204";
import { viewOf } from "./views.js?v=83e40ea204";
import { select, trayCards } from "./selection.js?v=83e40ea204";
import { anyTold, hintsLeft, tell, wasTold } from "./hint-limit.js?v=83e40ea204";
import { state } from "./state.js?v=83e40ea204";
import { later, provide } from "./links.js?v=83e40ea204";
// "Aiuto" shows where a piece can go (a see-through copy), without moving it: the player puts it there.
// Each tap shows the next place that still leads to a solution: first the stored solution's, then those of the
// solutions in the database, then those found on the device, searched only when few pieces are missing (setting
// hintLocal): with many the search is long and often says nothing.
// The hint is always for the piece selected, which is never counted among those placed, even when it is in the
// figure: if it is right where it is, that is what the hint says first.
// Level «Mista», with none selected: a piece laid out of the figure gets its place at once; with none, the first tap names a
// piece of the tray and the next one shows where it goes.
// A game may have a number of hints only (hint-limit.ts): once they are over, what was told can be seen again.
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
/** The hint going on: its piece, the board it was made for, the places found, the one shown; named: only the piece told so far (level «Mista»); missing: the pieces still to place, this one too; local: whether to search on the device; asked, known: the database's places, before and after they come; answered: false if it did not say; already: the place told is where the piece lies. */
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
        hintWorker ||= new Worker(new URL("../count-worker.js?v=83e40ea204", import.meta.url), { type: "module" });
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
/** «Jolly come L3D1»: the piece, with the form the jolly takes there. */
const withForm = (p, c) => p.forms && c.formIndex != null ? t("{piece} come {form}", { piece: pieceLabel(p), form: p.forms[c.formIndex].name }) : pieceLabel(p);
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
    const piece = withForm(p, c);
    toast((p.onBoard ? t("Prova con {piece}: spostalo.", { piece }) : t("Prova con {piece}.", { piece })) + (more && " " + more), more ? 4000 : undefined);
}
const liesOn = (p, c) => p.onBoard && p.worldCells().map((x) => x.join()).sort().join("|") === c.k;
/** The pieces still to place, p among them wherever it is. */
const missingWith = (p) => game.pieces.filter((q) => q === p || !(q.onBoard && q.state === "ok")).length;
/** A hint for this piece on this board: its places, where it lies now first if it is in the figure; the database is asked meanwhile. */
function startHint(p, key) {
    const cands = hintCandidates(game, p), here = cands.findIndex((c) => liesOn(p, c));
    if (here > 0)
        cands.unshift(...cands.splice(here, 1));
    const missing = missingWith(p), local = missing < settings.hintLocal;
    // with no search on the device to fall back on, the server is given its time
    const asked = placesInDatabase(game, p, sourcesOn().includes("goalsNT"), local ? 6000 : 30000);
    return { piece: p, key, cands, at: -1, shown: 0, busy: false, missing, local, asked };
}
/** Waits for the database's places and tries them before the others not shown yet (from index i on), which are dropped if the device is not to search. */
async function databaseFirst(h, i) {
    const { places, answered } = await h.asked, known = h.known = new Set([...places, ...storedPlaces(game, h.piece)]);
    h.answered = answered;
    h.asked = undefined;
    const rank = (c) => (liesOn(h.piece, c) ? 0 : c.stored ? 1 : known.has(c.k) ? 2 : 3);
    h.cands.push(...h.cands.splice(i).filter((c) => h.local || c.stored || known.has(c.k)).sort((a, b) => rank(a) - rank(b)));
}
async function nextHint() {
    if (settings.hints === HINT.none || game.solved)
        return;
    const p = hintPiece();
    if (!p)
        return;
    const key = boardKey(p);
    const same = hint?.piece === p && hint.key === key ? hint : null;
    if (same?.busy)
        return; // for a board changed meanwhile, a new one
    const over = !hintsLeft() && !same?.named; // the place of a piece just named goes with its name
    if (over && !anyTold(p)) {
        if (!later.offerHint())
            noneLeft();
        return;
    }
    const h = same && same.local === missingWith(p) < settings.hintLocal ? same : startHint(p, key);
    hint = h;
    if (!h.cands.length) {
        toast(t("{piece}: non entra più nella figura, prova a togliere un pezzo.", { piece: pieceLabel(p) }));
        return;
    }
    // named by the tap before: now the place found then
    if (settings.hints === HINT.mixed && h.named) {
        h.named = false;
        h.shown++;
        showPlace(h, false);
        return;
    }
    if (over) {
        showAgain(h);
        return;
    }
    h.busy = true;
    h.already = false;
    toast(t("Cerco una posizione…"), 4000);
    // the next place after the one shown that leads to a solution (once round the list)
    let found = null;
    for (let n = 1; n <= h.cands.length && found === null; n++) {
        const changed = () => hint !== h || boardKey(p) !== h.key; // the board, meanwhile
        let i = (h.at + n) % h.cands.length;
        if (h.asked && !h.cands[i].stored) {
            await databaseFirst(h, i);
            if (changed()) {
                if (hint === h)
                    clearHint();
                return;
            }
            if (!h.cands.length)
                break;
            i = (h.at + n) % h.cands.length;
        }
        // without the search on the device only places of whole solutions are left
        const ok = !h.local || await placeWorks(p, h.cands[i].cells);
        if (changed()) {
            if (hint === h)
                clearHint();
            return;
        }
        if (ok || (ok === null && h.known?.has(h.cands[i].k)))
            found = i; // a search too long: the database knows
    }
    h.busy = false;
    if (found === null) {
        clearHint();
        const piece = pieceLabel(p);
        if (h.local)
            toast(t("{piece}: con i pezzi messi così non c'è soluzione, prova a toglierne uno.", { piece }));
        else
            toast((h.answered ? t("{piece}: con i pezzi messi così non ci sono soluzioni nel database, prova a toglierne uno.", { piece }) : t("{piece}: il database non risponde, riprova tra poco.", { piece }))
                + " " + t("(Mancano {n} pezzi: sul dispositivo cerco solo sotto i {max}.)", { n: h.missing, max: settings.hintLocal }), 6000);
        return;
    }
    const lap = found <= h.at;
    h.at = found;
    const c = h.cands[found];
    if (liesOn(p, c)) {
        h.already = true;
        h.shown++;
        hintGroup.visible = false; // the shape of the place told before
        hintSeq++;
        toast(t("{piece}: è già in un posto giusto.", { piece: pieceLabel(p) }) + " " + (h.cands.length > 1 && !lap ? t("Tocca ancora «Aiuto» per vederne un altro.") : t("Non ci sono altri posti.")), 4000);
        return;
    }
    tell(p, c);
    if (settings.hints === HINT.piece) {
        namePiece(p, c);
        return;
    }
    if (settings.hints === HINT.mixed && !p.onBoard && !h.shown) {
        h.named = true;
        namePiece(p, c, t("Tocca ancora «Aiuto» per vedere dove va."));
        return;
    }
    h.shown++;
    showPlace(h, lap);
}
const noneLeft = () => toast(t("Aiuti finiti per questa partita (massimo {max}).", { max: settings.hintMax }), 4000);
/** No hints left: the next of the places already told of this piece, but the one where it lies. */
function showAgain(h) {
    const p = h.piece, n = h.cands.length;
    for (let k = 1; k <= n; k++) {
        const i = (h.at + k) % n, c = h.cands[i];
        if (!wasTold(p, c) || liesOn(p, c))
            continue;
        h.at = i;
        h.already = false;
        if (settings.hints === HINT.piece) {
            namePiece(p, c);
            return;
        }
        h.shown++;
        showPlace(h, false);
        return;
    }
    noneLeft();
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
        toast(t("{piece}: messo al suo posto.", { piece: pieceLabel(p) }));
        return;
    }
    later.history.end();
    markHintCard();
    const piece = withForm(p, c);
    toast(lap && h.shown > 1 ? t("{piece}: non ci sono altre posizioni, ricomincio", { piece })
        : p.onBoard ? t("{piece}: posizione {n}. Portalo dove vedi la sagoma.", { piece, n: h.shown }) : t("{piece}: posizione {n}. Prendilo dal vassoio e portalo dove vedi la sagoma.", { piece, n: h.shown }));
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
    if (c && !hint.already && liesOn(p, c)) {
        hintGroup.visible = false;
        hint.doneKey = boardKey(null);
        markHintCard();
        // put where the hint said: let go, so the next «Aiuto» is for the next piece
        if (state.selected === p)
            setTimeout(() => { if (state.selected === p)
                select(null); }, 0);
        toast(t("{piece}: giusto!", { piece: pieceLabel(p) }));
    }
});
$("hint").addEventListener("click", () => nextHint());
provide({ clearHint });
