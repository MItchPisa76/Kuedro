// The piece being moved, the cards of the tray, the forms of the jolly.
import * as THREE from "../../vendor/three.module.min.js?v=fa6683778c";
import { find } from "../dom.js?v=fa6683778c";
import { t } from "./language.js?v=fa6683778c";
import { settings } from "./settings.js?v=fa6683778c";
import { S, game, isLocked, pieceLabel } from "./current-game.js?v=fa6683778c";
import { onTap, toast, ui } from "./ui.js?v=fa6683778c";
import { camera, cellToWorld } from "./scene.js?v=fa6683778c";
import { viewOf } from "./views.js?v=fa6683778c";
import { gestures } from "./controls.js?v=fa6683778c";
import { state } from "./state.js?v=fa6683778c";
import { later, provide } from "./links.js?v=fa6683778c";
/**
 * One piece at a time: with a piece selected, another one already on the board is taken only after
 * a click off the pieces, «Fatto» or Esc lets the first go. A piece from the tray may always be taken. Says why when not.
 */
function canSelect(p) {
    if (!p || p === state.selected)
        return true;
    if (isLocked(p)) {
        toast(t("{piece}: fisso, fa parte della soluzione di partenza.", { piece: pieceLabel(p) }));
        return false;
    }
    if (state.selected && p.onBoard) {
        const pieces = { held: pieceLabel(state.selected), piece: pieceLabel(p) };
        toast(settings.clickOut ? t("Prima lascia {held} con un clic fuori o «Fatto», poi prendi {piece}.", pieces) : t("Prima lascia {held} con «Fatto», poi prendi {piece}.", pieces), 3200);
        return false;
    }
    return true;
}
/**
 * Where a piece taken from the tray is laid round the figure (game.parkSpot; lower is better): in
 * sight, away from the edges of the screen and from the controls at the bottom, nearest the viewer.
 */
export function parkScore(cells) {
    const c = new THREE.Vector3(), w = new THREE.Vector3();
    for (const cell of cells)
        c.add(cellToWorld(cell, w));
    c.divideScalar(cells.length);
    const q = c.clone().project(camera);
    const off = Math.abs(q.x) > 0.8 || Math.abs(q.y) > 0.7;
    const low = q.y < -0.3; // under the piece controls and the tray
    return (off ? 300 : 0) + (low ? 150 : 0) + (c.distanceTo(camera.position) / S) * 10;
}
/** A piece let go on top of others goes to the nearest free place (none: back to the tray). Setting freeOnDrop. */
function offOthers(p) {
    if (!settings.freeOnDrop || !p.onBoard || isLocked(p))
        return;
    const under = overlapped(p);
    if (!under.length)
        return;
    const pos = game.freePosition(p), pieces = { piece: pieceLabel(p), under: under.map(pieceLabel).join(", ") };
    if (pos) {
        p.pos = pos;
        game.emit();
        toast(t("{piece} era sopra {under}: spostato nel posto libero più vicino.", pieces), 3200);
    }
    else {
        game.toTray(p);
        toast(t("{piece} era sopra {under}: torna nel vassoio.", pieces), 3200);
    }
}
/** The other pieces p is on top of. */
export const overlapped = (p) => [...new Set(game.sharedCells().filter((s) => s.pieces.includes(p)).flatMap((s) => s.pieces))].filter((q) => q !== p);
/** Selects p (null: none). False when it may not be taken now (see canSelect). */
export function select(p) {
    if (!canSelect(p))
        return false;
    const prev = state.selected;
    state.selected = p;
    if (prev && prev !== p)
        later.history.join(() => offOthers(prev)); // undone with the move that put it there
    // a piece put down (let go on the board, in place): is there still a solution with it there?
    if (prev && prev !== p && prev.onBoard && prev.state === "ok" && !isLocked(prev))
        later.checkPutDown(prev);
    if (p && !p.onBoard)
        game.placeFromTray(p, parkScore);
    if (!p || !p.isJolly)
        setJollyPanel(false);
    if (p)
        later.setGoalPanel(false);
    later.refresh();
    return true;
}
// cards
export const trayCards = game.pieces.map((p) => {
    const el = document.createElement("div");
    el.className = "card" + (p.isJolly ? " card--jolly" : "");
    el.innerHTML = `<span class="card__badge"></span><span class="card__label"></span>`;
    find(el, ".card__label").textContent = p.isJolly ? t("JOLLY") : p.pretty;
    el.addEventListener("pointerdown", (e) => { if (gestures() && !p.onBoard)
        state.pendingCard = { id: e.pointerId, piece: p, y: e.clientY }; });
    onTap(el, () => {
        if (p.isJolly) {
            if (select(p))
                setJollyPanel(true);
            return;
        }
        if (state.selected === p && p.onBoard)
            return;
        select(p);
    });
    ui.tray.appendChild(el);
    return { el, piece: p, badge: find(el, ".card__badge") };
});
// only the forms the figure can take: a flat figure has no use for the 3D ones
export const formCards = game.jollyChoice.map((i) => {
    const jolly = game.jolly; // the forms are the jolly's
    const el = document.createElement("div");
    el.className = "card";
    el.innerHTML = `<span class="card__label"></span>`;
    find(el, ".card__label").textContent = jolly.forms[i].name;
    onTap(el, () => {
        if (!canSelect(jolly))
            return;
        if (!jolly.formIndices().includes(i)) {
            toast(t("Questa forma del jolly non è nella soluzione della sfida."));
            return;
        }
        game.setJollyForm(i);
        viewOf(jolly).rebuild();
        if (!jolly.onBoard)
            game.placeFromTray(jolly, parkScore);
        select(jolly);
    });
    ui.jollyGrid.appendChild(el);
    return { el, index: i };
});
export function setJollyPanel(open) {
    if (open)
        later.setGoalPanel(false);
    ui.jollyPanel.classList.toggle("hidden", !open);
    if (open)
        formCards.find((c) => c.index === game.jolly?.formIndex)?.el.scrollIntoView({ block: "nearest", inline: "nearest" });
}
provide({ trayCards });
