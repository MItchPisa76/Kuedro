// How a piece looks: shape, groove, rounded edges, colour.
import * as THREE from "../../vendor/three.module.min.js";
import type { Cell, Piece, RGB } from "../game.js";
import { pieceGeometry as buildGeometry, woodMaterial } from "../material.js";
import { LOOK } from "./looks.js";
import { settings } from "./settings.js";
import { S } from "./current-game.js";
import { diffuse, normal } from "./scene.js";
import { state } from "./state.js";

/** Geometry of a piece (material.js); gap = groove between pieces, seed = which part of the grain. */
/** The groove between pieces (world units) for a kind of piece: "start" (laid by the challenge), "move", "fixed". */
/** Which pieces have which groove: laid by the challenge, being moved, put down. */
export type GapKind = "start" | "move" | "fixed";
const GAP_SETTING = { start: "gapStart", move: "gapMove", fixed: "gapFixed" } as const;
export const pieceGap = (kind: GapKind = "fixed") => (settings[GAP_SETTING[kind]] / 100) * S;
export const pieceGeometry = (cells: Cell[], pivot: Cell, gap = pieceGap(), seed = 0) => buildGeometry(cells, pivot, S, gap, seed);

// every piece material, so the «Smussatura» slider can round their edges again at once
const pieceMats = new Set<THREE.MeshStandardMaterial>();
// the rounded edges, in % of half a cell: the pieces put down have their own (Settings «Smussatura: fissati»)
export const pieceBevel = (kind: "fixed" | "other" = "other") => (kind === "fixed" ? settings.bevelFixed : settings.bevel) / 100;
export function pieceMaterial(color: RGB) {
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
  for (const m of pieceMats) { m.userData.bevel.value = pieceBevel(); m.userData.round.value = settings.bevelRound ? 1 : 0; }
}

// Kuedro logo engraved in gold on the square piece (like the real set): material.js, shared with the viewers
export const LOGO_PIECE = "O";

/** Colour of a piece: the chosen colour, or its own (the jolly takes the colour of its form). */
export const pieceColor = (p: Piece): RGB => state.mono || (p.forms ? p.forms[p.formIndex].color : p.color);
