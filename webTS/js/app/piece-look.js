import { pieceGeometry as buildGeometry, woodMaterial } from "../material.js?v=440d289448";
import { LOOK } from "./looks.js?v=440d289448";
import { settings } from "./settings.js?v=440d289448";
import { S } from "./current-game.js?v=440d289448";
import { diffuse, normal } from "./scene.js?v=440d289448";
import { state } from "./state.js?v=440d289448";
const GAP_SETTING = { start: "gapStart", move: "gapMove", fixed: "gapFixed" };
export const pieceGap = (kind = "fixed") => (settings[GAP_SETTING[kind]] / 100) * S;
export const pieceGeometry = (cells, pivot, gap = pieceGap(), seed = 0) => buildGeometry(cells, pivot, S, gap, seed);
// every piece material, so the «Smussatura» slider can round their edges again at once
const pieceMats = new Set();
// the rounded edges, in % of half a cell: the pieces put down have their own (Settings «Smussatura: fissati»)
export const pieceBevel = (kind = "other") => (kind === "fixed" ? settings.bevelFixed : settings.bevel) / 100;
export function pieceMaterial(color) {
    const m = woodMaterial({
        color, map: diffuse, normalMap: normal, normalScale: LOOK.normalScale,
        roughness: LOOK.roughness, metalness: LOOK.metalness, emissive: LOOK.emission,
        bevel: pieceBevel(), cavity: LOOK.cavity, round: settings.bevelRound,
    });
    pieceMats.add(m);
    return m;
}
/** Rounds the edges of every piece again (Settings «Smussatura»). */
export function applyBevel() {
    for (const m of pieceMats) {
        m.userData.bevel.value = pieceBevel();
        m.userData.round.value = settings.bevelRound ? 1 : 0;
    }
}
// Kuedro logo engraved in gold on the square piece (like the real set): material.js, shared with the viewers
export const LOGO_PIECE = "O";
/** Colour of a piece: the chosen colour, or its own (the jolly takes the colour of its form). */
export const pieceColor = (p) => state.mono || (p.forms ? p.forms[p.formIndex].color : p.color);
