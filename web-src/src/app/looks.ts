// The looks of the scene: colours, wood, lights (LOOKS).
import * as THREE from "../../vendor/three.module.min.js";
import type { RGB } from "../game.js";

// The Unity project renders in Gamma colour space with no tone mapping:
// turn off three.js colour management so colours and lighting are computed the same way.
THREE.ColorManagement.enabled = false;

/** A look of the scene: colours, wood, lights (see LOOKS). */
interface Look {
  background: RGB;
  cell: number;
  textures: "beech" | "rosewood";
  roughness: number;
  metalness: number;
  normalScale: number;
  gap: number;
  bevel: number;
  cavity: number;
  emission: number;
  selectBoost: number;
  solvedPulse: number;
  color: RGB | null;
  multicolor: boolean;
  ambientSky: RGB;
  ambientGround: RGB;
  ambientBoost: number;
  key: number;
  keyDir?: number[];
  spotIntensity: number;
  spotShadow: boolean;
  outline: number;
  spotAngle: number;
  shadow: number;
  selectLight: number;
  /** how far the light of the selected piece reaches, in cells */
  selectReach: number;
  fov: number;
}
/** new THREE.Color from [r, g, b] 0..1. */
export const rgb = (c: RGB) => new THREE.Color(c[0], c[1], c[2]);

/**
 * Looks. "legno" (default) imitates the real Kuedro set: stained beech, satin finish, rounded edges,
 * a thin groove between pieces, every piece the same colour. "unity" is the look of the Unity scene
 * (see README for the mapping). Choose with ?look=unity.
 */
const LOOKS: Record<"legno" | "unity", Look> = {
  legno: {
    background: [0.925, 0.878, 0.784], // warm beige (#ece0c8)
    cell: 3,
    textures: "beech", // procedural beech grain (material.js)
    roughness: 0.42, // satin varnish
    metalness: 0,
    normalScale: 0.2, // the grain is felt more than seen
    gap: 0.03, // each face pulled in by 3% of a cell: a groove of 6% between two pieces
    bevel: 0.14, // rounded edges: 14% of half a cell
    cavity: 0.32, // inside corners a little darker
    emission: 0.0,
    selectBoost: 0.2, // the selected piece glows a little
    solvedPulse: 0.12,
    color: [0.88, 0.11, 0.16], // the red of the photos; ?color=rrggbb or the picker change it
    multicolor: false,
    ambientSky: [0.82, 0.82, 0.84],
    ambientGround: [0.46, 0.42, 0.4],
    ambientBoost: 1,
    key: 1.9, // directional light from the top right, behind: long soft shadow toward the front left
    keyDir: [0.55, 0.75, -0.35],
    spotIntensity: 0.45,
    spotShadow: false,
    outline: 0.22,
    spotAngle: 150, // wide: evenly lit up to the edges of the screen, not only in the middle
    shadow: 0.34,
    selectLight: 0.25,
    selectReach: 8,
    fov: 60,
  },
  unity: {
    background: [0.96, 0.96, 0.86], // Color.beige, set by MTCSelectionManagerCenter.background
    cell: 3, // BaseCube is scaled x3 in Mino.AddCube
    textures: "rosewood", // rosewood_veneer1 diffuse + nor_gl
    roughness: 1 - 0.589, // Standard shader: smoothness = albedo alpha (1) x _GlossMapScale 0.589
    metalness: 0, // _Metallic 0
    normalScale: 1.3, // _BumpScale 1.3
    gap: 0, bevel: 0, cavity: 0,
    emission: 0.55, // Unity: _EmissionColor = piece colour (1.0). Lower here so the wood and light show.
    selectBoost: 0.055, // baseMaterialSelected
    solvedPulse: 0.2, // baseMaterialGoodFixed
    color: null,
    multicolor: true,
    ambientSky: [0.212, 0.227, 0.259], // RenderSettings ambient (skybox gradient)
    ambientGround: [0.047, 0.043, 0.035],
    ambientBoost: 2.2, // Unity's skybox ambient is brighter than the plain gradient colours
    key: 0,
    spotIntensity: 1, // Spot Light on the camera: intensity 1, angle 96, soft shadows
    spotShadow: true,
    spotAngle: 96,
    shadow: 0.18,
    outline: 0.4,
    selectLight: 0.6, // UpdateSpotLight: point light on the selected piece
    selectReach: 4,
    fov: 60,
  },
};
export const LOOK_NAME = new URLSearchParams(location.search).get("look") === "unity" ? "unity" : "legno";
export const LOOK = LOOKS[LOOK_NAME];
