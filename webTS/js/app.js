// Kuedro prototype: three.js rendering + phone UI on top of game.js.
import "./webgl-check.js?v=2c80a50e1f"; // first: stops here with a message if there is no WebGL
import * as THREE from "../vendor/three.module.min.js?v=2c80a50e1f";
import { LEVEL } from "./level-data.js?v=2c80a50e1f";
import { $, find, kids } from "./dom.js?v=2c80a50e1f";
import { tableProfiles, sendProfile, removeProfile } from "./profiles-db.js?v=2c80a50e1f";
import { Game, ROTATIONS, usefulTurns, hintFromSolution, mixedHintPiece, hintCandidates, goalsFromUnity, levelFromUnityBlocks, coverProblem, countCovers, findLayouts, partialProblem, challengeFrom, fewerPieces, placedHashes, countSql, hiddenEmpty, readGoals, inDatabase } from "./game.js?v=2c80a50e1f";
import { homography, project, cameraFromBase, analyse, findCorners, pieceMask, refineFit, poseCamera, outline, overlap, detectCells, fitOrbit } from "./photo.js?v=2c80a50e1f";
import { History, applySnapshot } from "./history.js?v=2c80a50e1f";
import { dbQuery, firstNumber } from "./db.js?v=2c80a50e1f";
import { GOAL_NAMES } from "./goal-names.js?v=2c80a50e1f";
import { codeOfName, customGoals, encodeFigure, isCustomName, loadFigures } from "./figures.js?v=2c80a50e1f";
import { decodePrint } from "./face-print.js?v=2c80a50e1f";
import { FixedOptions, canBeFixed, readOpts } from "./level-options.js?v=2c80a50e1f";
import { createPrintBox } from "./print-box.js?v=2c80a50e1f";
import { changeGoal } from "./shared-figures.js?v=2c80a50e1f";
import { printDecals } from "./print-decals.js?v=2c80a50e1f";
import { ORIGINS, SOURCES, SOURCE_NAMES, codeOf, goalsOf, newGoals, originsOf, readSources, shownGoals, toggleSource } from "./goal-sources.js?v=2c80a50e1f";
import { findSolution } from "./solver.js?v=2c80a50e1f";
import { SolutionCounts, countText, solutionsWord } from "./solution-counts.js?v=2c80a50e1f";
import { createSolutionsDb } from "./solutions-db.js?v=2c80a50e1f";
import { keptTags, loadTags, readOff, tagMenu, tagsOf, toggleOff } from "./tags.js?v=2c80a50e1f";
import { ownSolutions, searchStatus, statusText } from "./solutions-search.js?v=2c80a50e1f";
import { REACTIONS, reactionPose } from "./reactions.js?v=2c80a50e1f";
import { celebrate } from "./celebrate.js?v=2c80a50e1f";
import { findProfile, fileProfiles, localProfiles, saveLocalProfile, deleteLocalProfile, encodeProfile, DEFAULT_PANEL, DEFAULT_PROFILE, clearOwnChoices, ownKey, importOldAdminChoices } from "./profiles.js?v=2c80a50e1f";
import { pieceGeometry as buildGeometry, pieceEdges, edgeBars, beechTextures, woodMaterial, parseColor, colorHex, logoDecals, logoMaterial, LOGO_GOLD, logoColor, setLogoColor, shadowFloor } from "./material.js?v=2c80a50e1f";
import { LIGHT, WHITE, lightLevel, lightColor, lighting } from "./light.js?v=2c80a50e1f";
// The Unity project renders in Gamma colour space with no tone mapping:
// turn off three.js colour management so colours and lighting are computed the same way.
THREE.ColorManagement.enabled = false;
/** new THREE.Color from [r, g, b] 0..1. */
const rgb = (c) => new THREE.Color(c[0], c[1], c[2]);
/**
 * Looks. "legno" (default) imitates the real Kuedro set: stained beech, satin finish, rounded edges,
 * a thin groove between pieces, every piece the same colour. "unity" is the look of the Unity scene
 * (see README for the mapping). Choose with ?look=unity.
 */
const LOOKS = {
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
const LOOK_NAME = new URLSearchParams(location.search).get("look") === "unity" ? "unity" : "legno";
const LOOK = LOOKS[LOOK_NAME];
// ------------------------------------------------------------------ level
async function loadLevel() {
    const q = new URLSearchParams(location.search).get("level");
    if (!q)
        return LEVEL;
    try {
        const res = await fetch(q);
        const data = await res.json();
        if (Array.isArray(data))
            return levelFromUnityBlocks(data, [4, 4, 4]);
        return data;
    }
    catch (e) {
        console.warn("Level not loaded, using the built-in one", e);
        return LEVEL;
    }
}
/**
 * Target figures (the Unity "goals" table with solution counts and one stored solution each).
 * data/goals.json by default; ?goals=URL loads them from elsewhere, either in that format or as raw
 * Unity rows (then ?solutions=URL adds the stored solutions). Returns [] if nothing loads.
 */
async function loadGoals() {
    const q = new URLSearchParams(location.search);
    const get = async (url) => (await fetch(url)).json();
    try {
        const data = await get(q.get("goals") || "data/goals.json?v=2c80a50e1f");
        if (!Array.isArray(data))
            return [];
        if (data.length && data[0].hashSeeds !== undefined) {
            const solUrl = q.get("solutions");
            const sols = solUrl ? await get(solUrl).catch(() => []) : [];
            return goalsFromUnity(data, Array.isArray(sols) ? sols : []);
        }
        return readGoals(data);
    }
    catch (e) {
        console.warn("Target figures not loaded, using the plain box", e);
        return [];
    }
}
const goalLabel = (g) => (g ? g.title || GOAL_NAMES[g.name] || g.name : "Cubo");
const DEFAULT_GOAL = "Cube4x4x4";
// The admin version (?admin=1) edits a profile of base settings, the simple game's unless ?profile= names another:
// every change is saved in it at once (section «profiles»). ?profile=name (or ~inline) plays with one:
// its settings are the base and ⚙ shows only the rows it lets the player change (js/profiles.js).
// With neither, the game is the simple one (profile DEFAULT_PROFILE); ?advanced=1 is the full game, every setting.
const yes = (k) => ["1", "yes", "true"].includes(new URLSearchParams(location.search).get(k) ?? "");
const ADMIN = yes("admin");
const ADVANCED = yes("advanced");
const OWN_KEYS = ["kuedro.settings", "kuedro.color.", "kuedro.controls"]; // the player's own choices
if (ADMIN)
    await importOldAdminChoices("kuedro.color." + LOOK_NAME, OWN_KEYS);
const askedProfile = new URLSearchParams(location.search).get("profile");
const profile = await findProfile(askedProfile || (ADVANCED && !ADMIN ? null : DEFAULT_PROFILE))
    ?? (ADMIN ? await findProfile(DEFAULT_PROFILE) : null);
const reduced = !!profile && !ADMIN;
// localStorage can be blocked (private mode, sandboxed frames): then the choice is simply not kept.
// With a profile the player's own choices are kept apart («kuedro.settings@scuola»), so they never mix.
// The admin version has no choices of its own: what changes there goes into the profile (`admin.changed`).
const isOwnKey = (k) => OWN_KEYS.some((o) => k.startsWith(o));
const nsKey = (k) => (reduced && isOwnKey(k) ? ownKey(k, profile.name) : k);
/** What the admin version does when a setting changes and with «Ripristina» (set in the section «profiles»). */
let admin = null;
const store = {
    get: (k) => { if (ADMIN && isOwnKey(k))
        return null; try {
        return localStorage.getItem(nsKey(k));
    }
    catch {
        return null;
    } },
    set: (k, v) => {
        if (ADMIN && isOwnKey(k)) {
            admin?.changed();
            return;
        }
        try {
            localStorage.setItem(nsKey(k), v);
        }
        catch { /* not kept */ }
    },
};
// Settings (⚙): kept in localStorage as one JSON; a URL parameter of the same name wins for this visit
// (?shadows=0, ?hints=0..4, ?sens=1.5, ...). Colour and controls keep their own keys (see below).
const SETTINGS = { shadows: true, help: true, zones: true, arrows: true, outToTray: true, skipTurns: true, clickOut: true, zonesOne: true, selFrame: true, showOverlap: true, freeOnDrop: true, reactions: true, sens: 1, viewSpeed: 1, hints: 2, solCount: true, solLocal: false, searchDone: false, sources: "goals,goalsNT", tagsOff: "", tagTabs: false, gapStart: 3, gapMove: 3, gapFixed: 3, bevel: Math.round(LOOK.bevel * 100), bevelFixed: Math.round(LOOK.bevel * 100), bevelRound: false,
    zoomBtns: "auto", progress: false, emptyCells: "ghost", bg: "", light: LIGHT.normal, lightColor: WHITE, logoColor: LOGO_GOLD, facePrint: true, print: "" };
/** Settings read and written by name (the loops over the rows of ⚙): the same object. */
const byName = (s) => s;
// the choices of the settings made of a few words
const CHOICES = { zoomBtns: ["auto", "show", "hide"], emptyCells: ["outline", "ghost", "cubes"] };
// the base: the defaults, then the profile's (only known keys of the right type)
const BASE_SETTINGS = { ...SETTINGS };
for (const [k, v] of Object.entries(profile?.settings || {}))
    if (k in SETTINGS && typeof v === typeof byName(SETTINGS)[k] && (!CHOICES[k] || CHOICES[k].includes(v)))
        byName(BASE_SETTINGS)[k] = v;
const settings = { ...BASE_SETTINGS };
try {
    Object.assign(settings, JSON.parse(store.get("kuedro.settings") || "{}"));
}
catch { /* defaults */ }
for (const [k, d] of Object.entries(SETTINGS)) {
    const q = new URLSearchParams(location.search).get(k);
    if (q === null || k === "print")
        continue; // ?print= is of the figure of the address alone (printCode)
    byName(settings)[k] = typeof d === "boolean" ? !["0", "false", "no"].includes(q) : typeof d === "number" ? Number(q) || d : q;
}
// the groove between pieces, in % of a cell, one for each kind of piece: laid by the challenge, the one
// being moved, the ones put down (0 allowed: ?gapMove=0). The old on/off «gap» setting maps to all three.
{
    let old = null;
    try {
        old = JSON.parse(store.get("kuedro.settings") || "{}").gap;
    }
    catch { /* none */ }
    for (const k of ["gapStart", "gapMove", "gapFixed"]) {
        const q = new URLSearchParams(location.search).get(k);
        let v = q !== null ? Number(q) : old === false && settings[k] === SETTINGS[k] ? 0 : Number(settings[k]);
        settings[k] = Number.isFinite(v) ? Math.min(20, Math.max(0, Math.round(v))) : SETTINGS[k];
    }
    // the rounded edges, in % of half a cell (0 = sharp, ?bevel=0 allowed)
    for (const k of ["bevel", "bevelFixed"]) {
        const q = new URLSearchParams(location.search).get(k);
        const v = Number(q !== null ? q : settings[k]);
        settings[k] = Number.isFinite(v) ? Math.min(40, Math.max(0, Math.round(v))) : SETTINGS[k];
    }
}
// the levels of «Aiuto» (data-level of the buttons in ⚙)
const HINT = { none: 0, piece: 1, place: 2, put: 3, mixed: 4 };
/** Every setting within its limits, wherever it comes from (browser, profile, address, options of the figure). */
function tidySettings() {
    const within = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(v) || 0));
    for (const k of ["sens", "viewSpeed"])
        settings[k] = Math.min(2, Math.max(0.5, Number(settings[k]) || 1));
    for (const k of ["gapStart", "gapMove", "gapFixed"])
        settings[k] = within(settings[k], 0, 20);
    for (const k of ["bevel", "bevelFixed"])
        settings[k] = within(settings[k], 0, 40);
    settings.light = lightLevel(settings.light);
    settings.lightColor = lightColor(settings.lightColor);
    settings.logoColor = logoColor(settings.logoColor);
    settings.hints = Math.min(HINT.mixed, Math.max(HINT.none, Math.round(Number(settings.hints)))) || (settings.hints === 0 ? HINT.none : HINT.place);
    for (const [k, list] of Object.entries(CHOICES))
        if (list && !list.includes(byName(settings)[k]))
            byName(settings)[k] = byName(BASE_SETTINGS)[k];
}
tidySettings();
/** The options fixed for the figure being played (section «the figure's own options»): over the settings, never saved with them. */
const fixed = new FixedOptions((k) => (k === "color" ? (mono ? colorHex(mono) : "multi") : k === "controls" ? controlsMode : Object.hasOwn(SETTINGS, k) ? byName(settings)[k] : undefined), (k, v) => {
    if (k === "color")
        mono = v === "multi" ? null : parseColor(String(v)) ?? mono;
    else if (k === "controls")
        controlsMode = CONTROLS.includes(String(v)) ? String(v) : controlsMode;
    else
        byName(settings)[k] = v;
});
/** A setting for all the figures, whatever is fixed for this one. */
const generalSetting = (k) => fixed.general(k);
const saveSettings = () => {
    const out = {};
    for (const k of Object.keys(SETTINGS))
        if (generalSetting(k) !== byName(BASE_SETTINGS)[k])
            out[k] = generalSetting(k);
    store.set("kuedro.settings", JSON.stringify(out));
};
const [level, unityGoals] = await Promise.all([loadLevel(), loadGoals()]);
/** The tables the figures are read from (⚙). */
const sourcesOn = () => readSources(settings.sources);
/** The game's own figure with the shape of a player's one (goal=mia-CODE), if any: the menu shows it once. */
const builtInOf = (name) => (!sourcesOn().includes("goals") ? undefined : unityGoals.find((g) => encodeFigure(g.cells) === codeOfName(name)));
const goals = [...unityGoals, ...customGoals(location.search).filter((g) => !builtInOf(g.name))]; // the player's own figures (build.html) last
const asked = new URLSearchParams(location.search).get("goal") || store.get("kuedro.goal") || DEFAULT_GOAL;
const wanted = (isCustomName(asked) && builtInOf(asked)?.name) || asked;
const goal = goals.find((g) => g.name === wanted) || goals.find((g) => g.name === DEFAULT_GOAL) || goals[0] || null;
const ownGoal = !!goal && !inDatabase(goal); // not one of the Unity database: its solutions come with it
if (goal)
    store.set("kuedro.goal", goal.name);
// One colour for every piece (like the real set), or each piece its own colour ("multi").
// ?color=rrggbb or ?color=multi; the last choice from the picker is kept.
const colorChoice = new URLSearchParams(location.search).get("color") || store.get("kuedro.color." + LOOK_NAME) || profile?.color;
let mono = colorChoice === "multi" ? null : parseColor(colorChoice) || (LOOK.multicolor ? null : LOOK.color);
const game = new Game(level, goal);
const S = LOOK.cell;
const D = game.dims;
// ------------------------------------------------------------------ renderer
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // gamma workflow, like Unity
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = settings.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.autoClear = false;
renderer.setClearColor(rgb(parseColor(settings.bg) ?? LOOK.background), 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(LOOK.fov, 1, 0.3, 1000);
scene.add(camera);
// Lights
const hemi = new THREE.HemisphereLight(rgb(LOOK.ambientSky), rgb(LOOK.ambientGround), Math.PI * LOOK.ambientBoost);
scene.add(hemi);
// Unity "Spot Light" is a child of the camera. Its range (10) is extended here so it reaches the board.
const spot = new THREE.SpotLight(0xffffff, Math.PI * LOOK.spotIntensity, 0, THREE.MathUtils.degToRad(LOOK.spotAngle / 2), 0.45, 0);
spot.position.set(-1.6, 0.8, 0);
spot.castShadow = LOOK.spotShadow;
spot.shadow.mapSize.set(1024, 1024);
spot.shadow.bias = -0.0004;
spot.shadow.radius = 3;
camera.add(spot);
camera.add(spot.target);
spot.target.position.set(0, 0, -1);
// Highlight on the selected piece (MTCSelectionManagerCenter.UpdateSpotLight).
const selLight = new THREE.PointLight(0xffffff, 0, 12, 0);
scene.add(selLight);
// Studio key light (legno): follows the camera, so the shadow always falls toward the front left
const boardRadius = new THREE.Vector3(D[0], D[1], D[2]).length() * S / 2;
let key = null;
if (LOOK.key) {
    key = new THREE.DirectionalLight(0xffffff, Math.PI * LOOK.key);
    const kd = LOOK.keyDir ?? [0, 1, 0];
    key.position.set(kd[0], kd[1], kd[2]).setLength(boardRadius * 4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.04;
    key.shadow.radius = 6;
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -boardRadius * 2.6;
    sc.right = sc.top = boardRadius * 2.6;
    sc.near = boardRadius;
    sc.far = boardRadius * 8;
    camera.add(key);
    scene.add(key.target); // the centre of the board
}
// Textures: procedural beech (legno) or rosewood_veneer1 (unity), tinted by the piece colour
let diffuse, normal;
if (LOOK.textures === "beech")
    ({ map: diffuse, normalMap: normal } = beechTextures());
else {
    const texLoader = new THREE.TextureLoader();
    diffuse = texLoader.load("textures/rosewood_diff_1k.jpg");
    normal = texLoader.load("textures/rosewood_nor_1k.jpg");
    for (const t of [diffuse, normal]) {
        t.colorSpace = THREE.NoColorSpace;
        t.anisotropy = 4;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
    }
}
// ------------------------------------------------------------------ board
const boardSize = new THREE.Vector3(D[0] * S, D[1] * S, D[2] * S);
const cellToWorld = (c, out = new THREE.Vector3()) => out.set((c[0] - (D[0] - 1) / 2) * S, (c[1] - (D[1] - 1) / 2) * S, (c[2] - (D[2] - 1) / 2) * S);
function buildBoard() {
    const g = new THREE.Group();
    const h = boardSize.clone().multiplyScalar(0.5);
    // floor grid under the figure: one square per column of the target
    const lines = [];
    const foot = new Set(game.targetCells.map((c) => c[0] + "," + c[2]));
    for (const k of foot) {
        const [x, z] = k.split(",").map(Number);
        const x0 = -h.x + x * S, z0 = -h.z + z * S;
        lines.push(x0, -h.y, z0, x0 + S, -h.y, z0, x0 + S, -h.y, z0, x0 + S, -h.y, z0 + S, x0 + S, -h.y, z0 + S, x0, -h.y, z0 + S, x0, -h.y, z0 + S, x0, -h.y, z0);
    }
    const grid = new THREE.BufferGeometry();
    grid.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
    const floorGrid = new THREE.LineSegments(grid, new THREE.LineBasicMaterial({ color: 0x5a4a32, transparent: true, opacity: 0.55 }));
    floorGrid.name = "floorGrid";
    g.add(floorGrid);
    // the target figure: a faint ghost with its outline (Unity: SolutionPrimalCube wires)
    const ghostGeo = pieceGeometry(game.targetCells, [0, 0, 0], 0);
    const ghost = new THREE.Mesh(ghostGeo, new THREE.MeshBasicMaterial({ color: 0x5a4a32, transparent: true, opacity: 0.07, depthWrite: false }));
    ghost.position.copy(cellToWorld([0, 0, 0]));
    const outline = new THREE.LineSegments(pieceEdges(game.targetCells, [0, 0, 0], S, 0), new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: LOOK.outline }));
    outline.position.copy(ghost.position);
    ghost.name = "targetGhost";
    g.add(ghost, outline);
    // floor that only shows shadows
    const floor = shadowFloor(boardRadius * 12, -h.y - 0.02, LOOK.shadow);
    floor.name = "shadowFloor";
    floor.visible = settings.shadows;
    g.add(floor);
    return g;
}
const GAP_SETTING = { start: "gapStart", move: "gapMove", fixed: "gapFixed" };
const pieceGap = (kind = "fixed") => (settings[GAP_SETTING[kind]] / 100) * S;
const pieceGeometry = (cells, pivot, gap = pieceGap(), seed = 0) => buildGeometry(cells, pivot, S, gap, seed);
// every piece material, so the «Smussatura» slider can round their edges again at once
const pieceMats = new Set();
// the rounded edges, in % of half a cell: the pieces put down have their own (Settings «Smussatura: fissati»)
const pieceBevel = (kind = "other") => (kind === "fixed" ? settings.bevelFixed : settings.bevel) / 100;
function pieceMaterial(color) {
    const m = woodMaterial({
        color, map: diffuse, normalMap: normal, normalScale: LOOK.normalScale,
        roughness: LOOK.roughness, metalness: LOOK.metalness, emissive: LOOK.emission,
        bevel: pieceBevel(), cavity: LOOK.cavity, round: settings.bevelRound,
    });
    pieceMats.add(m);
    return m;
}
/** Rounds the edges of every piece again (Settings «Smussatura»). */
function applyBevel() {
    for (const m of pieceMats) {
        m.userData.bevel.value = pieceBevel();
        m.userData.round.value = settings.bevelRound ? 1 : 0;
    }
}
// Kuedro logo engraved in gold on the square piece (like the real set): material.js, shared with the viewers
const LOGO_PIECE = "O";
// the print on the sides of the figure: each piece in its place carries its part. It is, first of all, the one of the address,
// then the one saved in this browser with the figure (build.html), the figure's own on the server, the general one of ⚙
const addressPrint = new URLSearchParams(location.search).get("print");
/** The figure's row of goalsNT: undefined until the server answers, null if it has none. */
let levelRow;
const savedFigure = goal && loadFigures().find((f) => f.code === encodeFigure(goal.cells));
/** The print saved here, until the server says its own: after that only if the server has not taken it. */
const savedPrint = () => (savedFigure?.print && (!levelRow || savedFigure.print !== savedFigure.printSent) ? savedFigure.print : "");
const printCode = () => addressPrint ?? (savedPrint() || settings.print);
let printed = printCode();
const newFacePrint = () => { const print = decodePrint(printed); return print && printDecals(print, game.targetCells); };
let facePrint = newFacePrint();
/** Shows the print chosen now, if it is another. */
function applyFacePrint() {
    if (printBox.code() !== settings.print)
        printBox.set(settings.print); // not while a text is about to be written
    $("setPrintOwn").classList.toggle("hidden", printCode() === settings.print);
    if (printCode() !== printed) {
        printed = printCode();
        for (const v of views)
            v.clearPrint();
        facePrint?.dispose();
        facePrint = newFacePrint();
        buildPreview();
    }
    for (const v of views)
        v.showLogos();
}
/** The pieces put down whose check is not over, and the ones it found no solution with (and where they are): no print on them. */
const unchecked = new Set(), refused = new Map();
const placeKey = (p) => [p.pos, p.rot, p.formIndex].join();
/** Colour of a piece: the chosen colour, or its own (the jolly takes the colour of its form). */
const pieceColor = (p) => mono || (p.forms ? p.forms[p.formIndex].color : p.color);
const rotQuat = ROTATIONS.map((m) => {
    const mat = new THREE.Matrix4().set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
    return new THREE.Quaternion().setFromRotationMatrix(mat);
});
const SEL_COLOR = 0x0a6cff; // the frame of the selected piece: no piece has this blue
/** How fast a piece goes where it should (share of the way left, per second): laid by the challenge,
 *  taken from the tray or sent back to it, moved on the board. */
const FLY = { lay: 5, take: 8, move: 14 };
const HELD_RATE = 40; // the same for a piece following the pointer: right behind it, only smoothed
/** A piece on the screen: its mesh and outline on the board, its tray picture, how it flies to its place. */
class PieceView {
    piece;
    material;
    edgeMat;
    group;
    /** what is drawn, inside `group`: a reaction moves this one, so the piece's pose is never touched */
    body;
    mesh;
    edges;
    /** the thick frame that tells the selected piece (setting selFrame) */
    frame;
    /** the tray picture: shares geometry and material */
    thumb;
    thumbMesh;
    thumbRadius = 1;
    logos;
    /** its part of the print on the figure, and where the piece was when it was put on ("": none) */
    prints = [];
    printedAt = "";
    /** the print just appeared, shining */
    shine = null;
    /** the groove the geometry was built with */
    gap = 0;
    targetPos;
    targetQuat;
    /** at rest in the tray (its picture is drawn on its card): the next flight starts from there */
    inTray;
    /** seconds before the flight to its place starts (the challenge's pieces); in the tray until then */
    wait;
    /** how fast it goes where it should (FLY) */
    rate;
    /** the turns on their way, from the orientation `base`: played one by one round their own axes */
    swings = [];
    base = new THREE.Quaternion();
    /** how far the pointer pulls the piece from its cell while it is dragged (world) */
    slide = new THREE.Vector3();
    /** the party's hop, undone at the next frame */
    hopY = 0;
    partyColored = false;
    /** the answer to the check after it was put down, t seconds after its start (reactions.ts) */
    reaction = null;
    constructor(piece) {
        this.piece = piece;
        this.material = pieceMaterial(pieceColor(piece));
        this.edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
        this.group = new THREE.Group();
        this.mesh = new THREE.Mesh(undefined, this.material);
        this.mesh.castShadow = this.mesh.receiveShadow = true;
        this.mesh.userData.view = this;
        this.edges = new THREE.LineSegments(undefined, this.edgeMat);
        this.frame = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: SEL_COLOR }));
        this.frame.visible = false;
        this.body = new THREE.Group();
        this.body.add(this.mesh, this.edges, this.frame);
        this.group.add(this.body);
        this.group.visible = false;
        scene.add(this.group);
        // thumbnail copy (shares geometry and material)
        this.thumb = new THREE.Group();
        this.thumbMesh = new THREE.Mesh(undefined, this.material);
        this.thumb.add(this.thumbMesh);
        this.logos = [];
        this.rebuild();
        this.targetPos = new THREE.Vector3();
        this.targetQuat = new THREE.Quaternion();
        this.inTray = true;
        this.wait = 0;
        this.rate = FLY.take;
    }
    /** At the next frames: in the tray for «delay» seconds, then a slower flight from its card to its place. */
    flyIn(delay) { this.inTray = true; this.wait = delay; this.rate = FLY.lay; }
    /** On its way: to its place on the board, or back to the tray. */
    get flying() { return this.piece.onBoard ? this.wait > 0 || this.rate !== FLY.move : !this.inTray; }
    /** Puts the piece on its card in the tray, as big as its picture there (from under the board when the tray is hidden). */
    leaveTray() {
        const from = trayPose(this);
        if (from) {
            this.group.position.copy(from.pos);
            this.group.quaternion.copy(from.quat);
            this.group.scale.setScalar(from.scale);
        }
        else {
            this.group.position.copy(this.targetPos).add(new THREE.Vector3(0, -S * 4, S * 3));
            this.group.quaternion.copy(this.targetQuat);
            this.group.scale.setScalar(1);
        }
        this.inTray = false;
    }
    /** One step nearer to a pose. */
    glide(dt, pos, quat, scale) {
        const k = 1 - Math.exp(-dt * this.rate);
        this.group.position.lerp(pos, k);
        this.group.quaternion.slerp(quat, k);
        this.group.scale.setScalar(THREE.MathUtils.lerp(this.group.scale.x, scale, k));
    }
    /**
     * Shows a turn of the piece: call it before turning the piece in the game. Going from one orientation to
     * the other the shortest way would turn round some other axis, or the wrong way, for a half turn or for
     * turns asked one after the other. held: the pointer turns it, setting `angle` until it lets go.
     */
    swing(axis, angle, held = false) {
        if (!this.swings.length)
            this.base.copy(rotQuat[this.piece.rot]);
        const s = { axis: new THREE.Vector3(axis[0], axis[1], axis[2]), angle, now: 0, held };
        this.swings.push(s);
        return s;
    }
    /** Turning because asked, not because held. */
    get swinging() { return this.swings.some((s) => !s.held); }
    /** The orientation to show now (into targetQuat): where the turns have got to, else the piece's own. */
    playSwings(dt) {
        const own = rotQuat[this.piece.rot], q = new THREE.Quaternion();
        const at = (angle) => this.swings.reduce((t, s) => t.premultiply(q.setFromAxisAngle(s.axis, angle(s))), this.base.clone());
        for (const s of this.swings)
            s.now += (s.angle - s.now) * (1 - Math.exp(-dt * (s.held ? HELD_RATE : FLY.move)));
        if (this.swings.length && !this.swings.some((s) => s.held)) {
            // done, or the piece was put otherwise meanwhile (a hint, undo): straight to its orientation
            const done = this.swings.every((s) => Math.abs(s.angle - s.now) < 0.002);
            if (done || at((s) => s.angle).angleTo(own) > 0.01)
                this.swings = [];
        }
        this.targetQuat.copy(this.swings.length ? at((s) => s.now) : own);
    }
    /** The piece answers the check: a solution is still there («good») or none is left («bad»). */
    react(kind) {
        this.endReaction();
        const mark = document.createElement("div");
        mark.className = `reaction reaction--${kind}`;
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = REACTIONS[kind].mark;
        document.body.appendChild(mark);
        this.reaction = { kind, t: 0, mark };
    }
    endReaction() {
        if (!this.reaction)
            return;
        this.reaction.mark.remove();
        this.reaction = null;
        this.body.position.set(0, 0, 0);
        this.body.quaternion.identity();
        this.body.scale.setScalar(1);
        this.setColor(pieceColor(this.piece));
    }
    /** One step of the reaction, over the pose of `group`; gives how much light it adds. */
    playReaction(dt) {
        if (!this.reaction)
            return 0;
        const { kind, mark } = this.reaction;
        const pose = reactionPose(kind, (this.reaction.t += dt), stillMQ.matches);
        if (!pose) {
            this.endReaction();
            return 0;
        }
        // up and tilting as seen on the screen, round the middle of the piece, in the axes of `group`
        const back = this.group.quaternion.clone().invert(), middle = this.thumbMesh.position.clone().negate();
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const toward = new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion).applyQuaternion(back);
        this.body.quaternion.setFromAxisAngle(toward, pose.tilt);
        this.body.scale.setScalar(pose.scale);
        this.body.position.copy(right.multiplyScalar(pose.side * S)).add(new THREE.Vector3(0, pose.lift * S, 0)).applyQuaternion(back)
            .add(middle).sub(middle.clone().multiplyScalar(pose.scale).applyQuaternion(this.body.quaternion));
        this.material.emissive.set(REACTIONS[kind].color);
        const at = toScreen(this.group.localToWorld(middle.clone()));
        mark.style.left = at.x + "px";
        mark.style.top = at.y + "px";
        return pose.glow * 0.55;
    }
    /** Taken off the board: it flies back to its card, then its picture takes over. */
    updateHome(dt) {
        this.wait = 0;
        this.endReaction();
        this.swings = [];
        this.slide.set(0, 0, 0);
        if (!this.inTray) {
            this.rate = FLY.take;
            // the plain look: no frame, no warning, no party
            this.frame.visible = this.edges.visible = false;
            this.material.emissiveIntensity = LOOK.emission;
            this.material.opacity = 1;
            this.material.depthWrite = true;
            if (this.partyColored) {
                this.partyColored = false;
                this.setColor(pieceColor(this.piece));
            }
            const to = trayPose(this);
            if (to)
                this.glide(dt, to.pos, to.quat, to.scale);
            // near enough on the screen (the pose is near the camera: its scale tells how small things are there)
            this.inTray = !to || this.group.position.distanceTo(to.pos) < S * 0.1 * to.scale;
        }
        this.group.visible = !this.inTray;
    }
    clearPrint() {
        this.shine?.stop();
        this.shine = null;
        this.printedAt = "";
        for (const m of this.prints) {
            m.removeFromParent();
            m.geometry.dispose();
        }
        this.prints = [];
    }
    /**
     * The part of the figure's print on the piece: while it rests in the figure where some solution still has it (the check
     * after it is put down, checkPutDown; when it cannot tell, it shows). It appears shining.
     */
    showPrint(dt) {
        if (!facePrint)
            return;
        if (this.shine && !this.shine.step(dt))
            this.shine = null;
        const p = this.piece;
        const rests = settings.facePrint && p.onBoard && p.state === "ok" && !this.swings.length
            && this.group.position.distanceTo(this.targetPos) < S * 0.1 && this.group.quaternion.angleTo(this.targetQuat) < 0.1;
        let at = rests && refused.get(p) !== placeKey(p) ? placeKey(p) + ":" + this.gap : "";
        if (at === this.printedAt)
            return;
        // it appears once the piece is let go and checked; one already there stays (only the groove changed)
        const again = !!at && this.printedAt.split(":")[0] === placeKey(p);
        if (at && !again && (p === selected || unchecked.has(p)))
            at = "";
        if (at === this.printedAt)
            return;
        this.clearPrint();
        this.printedAt = at;
        this.prints = at ? facePrint.on(p.worldCells(), p.pos, S, this.gap) : [];
        for (const m of this.prints) {
            m.quaternion.copy(rotQuat[p.rot]).invert();
            this.mesh.add(m);
        }
        if (this.prints.length && !again)
            this.shine = facePrint.shine(this.prints);
    }
    /** The square piece's own logo gives way to the print of the figure, on the board and in the tray. */
    showLogos() { for (const d of this.logos)
        d.visible = !(facePrint && settings.facePrint); }
    /** The groove this piece should have now: by what it is (laid by the challenge, held, put down). */
    gapKind() { return isLocked(this.piece) ? "start" : this.piece === selected ? "move" : "fixed"; }
    rebuild() {
        const p = this.piece;
        this.mesh.geometry?.dispose();
        this.edges.geometry?.dispose();
        this.gap = pieceGap(this.gapKind());
        const g = pieceGeometry(p.cells, p.pivot, this.gap, p.index + 1);
        this.mesh.geometry = g;
        this.thumbMesh.geometry = g;
        this.edges.geometry = pieceEdges(p.cells, p.pivot, S, this.gap);
        this.frame.geometry.dispose();
        this.frame.geometry = edgeBars(this.edges.geometry, S * 0.07);
        // the logo on the faces as they are now (the groove moves them in)
        for (const d of this.logos)
            d.removeFromParent();
        this.logos = [];
        if (p.name === LOGO_PIECE && !p.isJolly)
            for (const parent of [this.mesh, this.thumbMesh])
                for (const d of logoDecals(p.cells, p.pivot, S, this.gap)) {
                    parent.add(d);
                    this.logos.push(d);
                }
        this.showLogos();
        // centre the thumbnail on the piece's bounding box
        g.computeBoundingBox();
        const ctr = g.boundingBox.getCenter(new THREE.Vector3());
        this.thumbMesh.position.copy(ctr).multiplyScalar(-1);
        this.thumbRadius = g.boundingBox.getSize(new THREE.Vector3()).length() / 2;
        this.setColor(pieceColor(p));
    }
    setColor(c) {
        this.material.color.setRGB(c[0], c[1], c[2]);
        this.material.emissive.setRGB(c[0], c[1], c[2]);
    }
    update(dt, selected, solved) {
        const p = this.piece;
        this.material.userData.bevel.value = pieceBevel(p.onBoard && this.gapKind() === "fixed" ? "fixed" : "other");
        if (this.hopY) {
            this.group.position.y -= this.hopY;
            this.hopY = 0;
        } // the party's hop, undone before moving on
        if (!p.onBoard) {
            this.showPrint(dt);
            this.updateHome(dt);
            return;
        }
        if (Math.abs(pieceGap(this.gapKind()) - this.gap) > 1e-9)
            this.rebuild(); // held, put down or laid: its own groove
        if (this.wait > 0) {
            this.wait -= dt;
            this.group.visible = false;
            return;
        }
        this.group.visible = true;
        cellToWorld(p.pos, this.targetPos).add(this.slide);
        this.playSwings(dt);
        if (this.inTray)
            this.leaveTray();
        this.glide(dt, this.targetPos, this.targetQuat, 1);
        // in hand: right behind the pointer
        const hand = 1 - Math.exp(-dt * HELD_RATE);
        if (this.swings.length)
            this.group.quaternion.slerp(this.targetQuat, hand);
        if (this.slide.lengthSq() > 0)
            this.group.position.lerp(this.targetPos, hand);
        if (this.rate !== FLY.move && this.group.position.distanceTo(this.targetPos) < S * 0.02) {
            this.rate = FLY.move;
            this.group.scale.setScalar(1);
        }
        this.showPrint(dt);
        const bad = p.state === "outside" || p.state === "overlap";
        let em = LOOK.emission;
        if (selected)
            em += LOOK.selectBoost;
        // put down where no solution is left: it glows until the board changes
        const dead = deadPiece === p;
        if (dead)
            em += 0.35 + 0.3 * Math.sin(performance.now() / 140);
        if (solved)
            em += LOOK.solvedPulse * (1 + Math.sin(performance.now() / 180));
        if (selected || solved)
            this.endReaction(); // taken again, or the party
        this.partyLook();
        em += this.playReaction(dt);
        this.material.emissiveIntensity = em;
        this.material.opacity = bad ? 0.72 : 1;
        this.material.depthWrite = !bad;
        this.edgeMat.color.set(bad ? 0xff3b30 : dead ? 0xffd24a : 0xffffff);
        this.edgeMat.opacity = bad ? 0.95 : dead ? 0.6 + 0.4 * Math.sin(performance.now() / 140) : selected ? 0.9 : 0;
        this.edges.visible = this.edgeMat.opacity > 0;
        this.frame.visible = selected && settings.selFrame;
        if (this.frame.visible)
            this.edges.visible = false; // the frame is on the same lines
    }
    /** The surprise of the party (see «celebration»): a hop in a wave, or every colour of the rainbow. */
    partyLook() {
        const s = partyTime(), i = this.piece.index;
        if (s === null) {
            if (this.partyColored) {
                this.partyColored = false;
                this.setColor(pieceColor(this.piece));
            }
            return;
        }
        if (party.surprise === "hop") {
            const ph = s * 7 - i * 0.6;
            if (ph > 0 && ph < Math.PI * 4) {
                this.hopY = S * 0.9 * Math.abs(Math.sin(ph)) * (1 - ph / (Math.PI * 4));
                this.group.position.y += this.hopY;
            }
        }
        else if (party.surprise === "rainbow") {
            const c = new THREE.Color().setHSL((s * 0.35 + i / 13) % 1, 0.85, 0.55);
            this.material.color.copy(c);
            this.material.emissive.copy(c);
            this.partyColored = true;
        }
    }
}
// ---- celebration: the figure finished (js/celebrate.js draws the fireworks, the pieces do the surprise)
/** The party going on: { surprise, start, seconds }, or null. */
let party = null;
let partyReady = false; // no party for a figure already finished when the page opens
const stillMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
/** Seconds since the party started, or null when there is none. */
function partyTime() {
    if (!party)
        return null;
    const s = (performance.now() - party.start) / 1000;
    if (s < party.seconds)
        return s;
    party = null;
    return null;
}
function startParty() {
    const c = celebrate(document.body, 6);
    party = { surprise: c.surprise, start: performance.now(), seconds: c.seconds, stop: c.stop };
    ui.solvedCheer.textContent = c.message;
}
function stopParty() {
    if (party)
        party.stop();
    party = null;
    ui.solvedCheer.textContent = "";
}
/** The pieces laid by the challenge: not to be moved or turned until a new game. */
const lockedPieces = new Set();
/** The piece put down last when, with it there, no solution is left (it glows); null otherwise. */
let deadPiece = null, deadKey = "";
const isLocked = (p) => lockedPieces.has(p) && p.onBoard;
let selected = null; // the piece being moved (declared before the views: they read it)
scene.add(buildBoard());
const views = game.pieces.map((p) => new PieceView(p));
const viewOf = (p) => views[p.index];
const formThumbs = game.jolly?.forms
    ? game.jolly.forms.map((f) => {
        const g = pieceGeometry(f.cells, f.cells[0]);
        g.computeBoundingBox();
        const m = new THREE.Mesh(g, pieceMaterial(mono || f.color));
        m.userData.color = f.color;
        m.position.copy(g.boundingBox.getCenter(new THREE.Vector3())).multiplyScalar(-1);
        const grp = new THREE.Group();
        grp.add(m);
        return { group: grp, mesh: m, radius: g.boundingBox.getSize(new THREE.Vector3()).length() / 2 };
    })
    : [];
// Target figures for the picker: thumbnails in a neutral wood colour
const goalThumb = (gl) => {
    const g = pieceGeometry(gl.cells, [0, 0, 0], 0);
    g.computeBoundingBox();
    const m = new THREE.Mesh(g, pieceMaterial(mono || [0.86, 0.7, 0.5]));
    m.position.copy(g.boundingBox.getCenter(new THREE.Vector3())).multiplyScalar(-1);
    const grp = new THREE.Group();
    grp.add(m);
    return { group: grp, mesh: m, radius: g.boundingBox.getSize(new THREE.Vector3()).length() / 2 };
};
const goalThumbs = goals.map(goalThumb);
// ------------------------------------------------------------------ thumbnails scene
const thumbScene = new THREE.Scene();
const thumbHemi = new THREE.HemisphereLight(rgb(LOOK.ambientSky), rgb(LOOK.ambientGround), Math.PI * LOOK.ambientBoost);
thumbScene.add(thumbHemi);
const thumbKey = new THREE.DirectionalLight(0xffffff, Math.PI * 0.9);
thumbKey.position.set(-2, 3, 4);
thumbScene.add(thumbKey);
/** «Luce»: on the board and on the cards' pictures alike (the lamp of the selected piece follows in `frame`). */
const setLight = lighting([hemi, spot, ...(key ? [key] : []), thumbHemi, thumbKey]);
const thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
const thumbHolder = new THREE.Group();
thumbScene.add(thumbHolder);
const THUMB_LABEL = 14; // px at the bottom of a card kept for its label: the piece is drawn a bit higher
/** Distance of the thumbnails' camera from a piece of this radius. */
const thumbDistance = (radius) => radius / Math.sin(THREE.MathUtils.degToRad(thumbCam.fov / 2)) * 1.02;
/** The slow turn of the pictures on the cards at time t (seconds). */
const thumbTurn = (t) => new THREE.Euler(0.45, t * 0.6, 0.15);
/**
 * Where a piece of the board has to be to look like its picture on its card in the tray: the flights
 * start and end there. A card scrolled away counts as just past the edge of the tray. Null with the tray hidden.
 */
function trayPose(v) {
    const card = trayCards[v.piece.index].el.getBoundingClientRect(), tray = ui.tray.getBoundingClientRect();
    if (!card.width || !tray.width)
        return null;
    const x = THREE.MathUtils.clamp(card.left + card.width / 2, tray.left - card.width / 2, tray.right + card.width / 2);
    const high = card.height - THUMB_LABEL, y = card.top + high / 2;
    camera.updateMatrixWorld();
    // on the near side of the board, so that it passes in front of the other pieces (nearer, it would look huge on the way)
    const depth = orbit.dist * 0.75;
    const ahead = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(depth).add(camera.position).project(camera).z;
    const pos = new THREE.Vector3((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2, ahead).unproject(camera);
    // pixels per world unit: on the card and on the board's camera at that depth
    const pxPerUnit = (px, fov, dist) => px / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2) * dist);
    const scale = pxPerUnit(high, thumbCam.fov, thumbDistance(v.thumbRadius)) / pxPerUnit(window.innerHeight, camera.fov, depth);
    const quat = camera.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(thumbTurn(performance.now() / 1000)));
    pos.add(v.thumbMesh.position.clone().multiplyScalar(scale).applyQuaternion(quat)); // the picture is centred on the piece's box
    return { pos, quat, scale };
}
// ------------------------------------------------------------------ camera orbit
const flat = game.dims[1] === 1;
const orbit = { theta: THREE.MathUtils.degToRad(flat ? 20 : 35), phi: THREE.MathUtils.degToRad(flat ? 55 : 28), dist: 30, zoom: 1, shift: 0, shiftX: 0 };
const orbitHome = { theta: orbit.theta, phi: orbit.phi };
/** Free screen area between the top bar and the dock: the board is framed there. */
const landscapeMQ = window.matchMedia("(orientation: landscape) and (max-height: 600px)");
function freeArea() {
    const w = window.innerWidth, h = window.innerHeight;
    const top = find(document, ".topbar").getBoundingClientRect().bottom;
    let bottom = Math.min(h, find(document, ".dock").getBoundingClientRect().top);
    let left = 0, right = w;
    if (landscapeMQ.matches) {
        // landscape: the controls float on the right, above the tray
        bottom = Math.min(h, ui.tray.getBoundingClientRect().top);
        const controls = ui.controls.getBoundingClientRect(); // no width: hidden
        if (controls.width)
            right = Math.max(w * 0.4, controls.left - 8);
        left = 56; // camera buttons
    }
    const jolly = $("jollyPanel");
    if (!jolly.classList.contains("hidden")) {
        // the figure stays in sight while a form is chosen: above the panel (a row) or beside it (a column)
        const r = jolly.getBoundingClientRect();
        if (r.width > w * 0.6)
            bottom = Math.min(bottom, r.top);
        else if (r.left + r.right > w)
            right = Math.min(right, r.left - 8);
        else
            left = Math.max(left, r.right + 8);
    }
    return { top, bottom: Math.max(top + 120, bottom), left, right };
}
/** Camera distance that fits the whole box in a band `bandH` pixels high. */
function fitDistance(bandH = window.innerHeight, bandW = window.innerWidth) {
    const r = boardSize.length() / 2;
    const t = Math.tan(THREE.MathUtils.degToRad(LOOK.fov) / 2);
    const vband = 2 * Math.atan(t * bandH / window.innerHeight);
    const hband = 2 * Math.atan(t * camera.aspect * bandW / window.innerWidth);
    return r / Math.sin(Math.min(vband, hband) / 2) * 1.02;
}
const camTarget = new THREE.Vector3(0, 0, 0);
let band = null; // the free area the board is framed in
function updateCamera(dt) {
    orbit.phi = THREE.MathUtils.clamp(orbit.phi, -1.45, 1.45);
    orbit.zoom = THREE.MathUtils.clamp(orbit.zoom, 0.4, 2.6);
    // keep the board centred in the free band (it moves when the controls open)
    const h = window.innerHeight, w = window.innerWidth;
    // not during a drag: taking a piece opens its controls, and the board would slip away under the pointer
    if (!band || !drag)
        band = freeArea();
    const fa = band;
    const k = 1 - Math.exp(-dt * 8);
    orbit.shift += (h / 2 - (fa.top + fa.bottom) / 2 - orbit.shift) * k;
    orbit.shiftX += (w / 2 - (fa.left + fa.right) / 2 - orbit.shiftX) * k;
    orbit.dist += (fitDistance(fa.bottom - fa.top, fa.right - fa.left) * orbit.zoom - orbit.dist) * k;
    camera.setViewOffset(w, h, orbit.shiftX, orbit.shift, w, h);
    const cp = Math.cos(orbit.phi);
    camera.position.set(camTarget.x + orbit.dist * cp * Math.sin(orbit.theta), camTarget.y + orbit.dist * Math.sin(orbit.phi), camTarget.z + orbit.dist * cp * Math.cos(orbit.theta));
    camera.lookAt(camTarget);
}
// ------------------------------------------------------------------ UI refs
const ui = {
    tray: $("tray"), controls: $("controls"), pieceName: $("pieceName"), pieceStatus: $("pieceStatus"),
    jollyForms: $("jollyForms"), jollyPanel: $("jollyPanel"), jollyGrid: $("jollyGrid"),
    progress: $("progress"), solved: $("solved"), solvedCheer: $("solvedCheer"), toast: $("toast"),
    solCount: $("solCount"),
    holes: $("holes"),
    goalBtn: $("goalBtn"), goalName: $("goalName"), goalPanel: $("goalPanel"), goalGrid: $("goalGrid"), solvedInfo: $("solvedInfo"),
};
let pendingCard = null; // a tray card pressed in gesture mode (it may be dragged to the table)
/**
 * One piece at a time: with a piece selected, another one already on the board is taken only after
 * a click off the pieces, «Fatto» or Esc lets the first go. A piece from the tray may always be taken. Says why when not.
 */
function canSelect(p) {
    if (!p || p === selected)
        return true;
    if (isLocked(p)) {
        toast(`${pieceLabel(p)}: fisso, fa parte della soluzione di partenza.`);
        return false;
    }
    if (selected && p.onBoard) {
        toast(`Prima lascia ${pieceLabel(selected)} ${settings.clickOut ? "con un clic fuori o «Fatto»" : "con «Fatto»"}, poi prendi ${pieceLabel(p)}.`, 3200);
        return false;
    }
    return true;
}
/**
 * Where a piece taken from the tray is laid round the figure (game.parkSpot; lower is better): in
 * sight, away from the edges of the screen and from the controls at the bottom, nearest the viewer.
 */
function parkScore(cells) {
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
    const pos = game.freePosition(p), was = `${pieceLabel(p)} era sopra ${under.map(pieceLabel).join(", ")}`;
    if (pos) {
        p.pos = pos;
        game.emit();
        toast(`${was}: spostato nel posto libero più vicino.`, 3200);
    }
    else {
        game.toTray(p);
        toast(`${was}: torna nel vassoio.`, 3200);
    }
}
/** The other pieces p is on top of. */
const overlapped = (p) => [...new Set(game.sharedCells().filter((s) => s.pieces.includes(p)).flatMap((s) => s.pieces))].filter((q) => q !== p);
/** Selects p (null: none). False when it may not be taken now (see canSelect). */
function select(p) {
    if (!canSelect(p))
        return false;
    const prev = selected;
    selected = p;
    if (prev && prev !== p)
        history.join(() => offOthers(prev)); // undone with the move that put it there
    // a piece put down (let go on the board, in place): is there still a solution with it there?
    if (prev && prev !== p && prev.onBoard && prev.state === "ok" && !isLocked(prev))
        checkPutDown(prev);
    if (p && !p.onBoard)
        game.placeFromTray(p, parkScore);
    if (!p || !p.isJolly)
        setJollyPanel(false);
    if (p)
        setGoalPanel(false);
    refresh();
    return true;
}
let toastTimer;
function toast(msg, ms = 2600) {
    ui.toast.textContent = msg;
    ui.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.add("hidden"), ms);
}
// cards
const trayCards = game.pieces.map((p) => {
    const el = document.createElement("div");
    el.className = "card" + (p.isJolly ? " card--jolly" : "");
    el.innerHTML = `<span class="card__badge"></span><span class="card__label"></span>`;
    find(el, ".card__label").textContent = p.isJolly ? "JOLLY" : p.pretty;
    el.addEventListener("pointerdown", (e) => { if (gestures() && !p.onBoard)
        pendingCard = { id: e.pointerId, piece: p, y: e.clientY }; });
    onTap(el, () => {
        if (p.isJolly) {
            if (select(p))
                setJollyPanel(true);
            return;
        }
        if (selected === p && p.onBoard)
            return;
        select(p);
    });
    ui.tray.appendChild(el);
    return { el, piece: p, badge: find(el, ".card__badge") };
});
// only the forms the figure can take: a flat figure has no use for the 3D ones
const formCards = game.jollyChoice.map((i) => {
    const jolly = game.jolly; // the forms are the jolly's
    const el = document.createElement("div");
    el.className = "card";
    el.innerHTML = `<span class="card__label"></span>`;
    find(el, ".card__label").textContent = jolly.forms[i].name;
    onTap(el, () => {
        if (!canSelect(jolly))
            return;
        if (!jolly.formIndices().includes(i)) {
            toast("Questa forma del jolly non è nella soluzione della sfida.");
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
function setJollyPanel(open) {
    if (open)
        setGoalPanel(false);
    ui.jollyPanel.classList.toggle("hidden", !open);
    if (open)
        formCards.find((c) => c.index === game.jolly?.formIndex)?.el.scrollIntoView({ block: "nearest", inline: "nearest" });
}
// target figure picker: a new figure reloads the page with ?goal=
const fmt = (n) => n.toLocaleString("it-IT");
const counts = new SolutionCounts(createSolutionsDb(() => sourcesOn().includes("goalsNT")), store);
/** The number on the card of a figure, or who made it. */
function showCardCount(el, gl) {
    const { total, origin } = counts.known(gl);
    find(el, ".card__info b").textContent = total ? fmt(total) : "";
    find(el, ".card__info small").textContent = total ? (origin === "database" ? "nel database" : total === 1 ? "soluzione" : "soluzioni")
        : gl.custom ? (gl.shared ? "dei giocatori" : "creata da te") : "";
}
const goalCard = (gl, i) => {
    const el = document.createElement("div");
    el.className = "card card--goal" + (gl === goal ? " card--selected" : "");
    el.innerHTML = `<span class="card__info"><b></b><small></small></span><span class="card__table"></span><span class="card__label"></span>`;
    find(el, ".card__label").textContent = goalLabel(gl);
    showCardCount(el, gl);
    onTap(el, () => {
        if (gl === goal) {
            setPreview(true);
            return;
        } // the figure already loaded: straight to its solution
        store.set("kuedro.goal", gl.name);
        try {
            sessionStorage.setItem("kuedro.menu", "1");
        }
        catch { }
        const q = new URLSearchParams(location.search);
        q.set("goal", gl.name);
        if (gl.custom)
            q.set("title", goalLabel(gl)); // one of the server's is not kept here: the address holds it
        else
            q.delete("title");
        q.delete("print"); // it was of the figure left
        location.search = q.toString();
    });
    ui.goalGrid.appendChild(el);
    return { el, index: i };
};
const goalCards = goals.map(goalCard);
// the tags of the figures (tags.ts): which figures the menu shows, all together or in tabs
let tagBook = keptTags();
let tagsAsked = false;
/** Asked to the server only when they matter: with the settings of the start every figure shows, in one grid. */
async function updateTags() {
    if (tagsAsked || !(ADMIN || settings.tagsOff || settings.tagTabs))
        return;
    tagsAsked = true;
    tagBook = (await loadTags()) ?? tagBook;
    showGoalTags();
    showTagSetting();
}
function showGoalTags() {
    const inMenu = shownGoals(goals, menuSources()), listed = goals.filter((_, i) => inMenu[i]);
    const menu = tagMenu(tagBook, listed, { off: settings.tagsOff, inTabs: settings.tagTabs, asked: [store.get("kuedro.tag"), ...(goal ? tagsOf(tagBook, goal) : [])] });
    const shows = new Set(listed.filter((_, i) => menu.shows[i]));
    const origins = originsOf(goals, menuSources());
    goalCards.forEach(({ el }, i) => {
        el.classList.toggle("hidden", !shows.has(goals[i]));
        const table = find(el, ".card__table");
        table.textContent = table.dataset.table = origins[i];
        table.title = ORIGINS[origins[i]];
    });
    $("goalNone").classList.toggle("hidden", menu.shows.includes(true));
    $("goalTabs").classList.toggle("hidden", !menu.tabs.length);
    $("goalTabs").replaceChildren(...menu.tabs.map((tag) => {
        const b = document.createElement("button");
        b.className = "btn btn--small" + (tag === menu.tab ? " btn--on" : "");
        b.textContent = tag;
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(tag === menu.tab));
        b.addEventListener("click", () => { store.set("kuedro.tag", tag); showGoalTags(); });
        return b;
    }));
}
/** ⚙ «Tag disponibili»: a button for each tag. */
function showTagSetting() {
    const off = readOff(settings.tagsOff);
    $("setTags").replaceChildren(...tagBook.tags.map((tag) => {
        const b = document.createElement("button"), on = !off.includes(tag);
        b.className = "btn btn--small" + (on ? " btn--on" : "");
        b.textContent = tag;
        b.setAttribute("aria-pressed", String(on));
        b.addEventListener("click", () => { settings.tagsOff = toggleOff(settings.tagsOff, tag); saveSettings(); showSettings(); });
        return b;
    }));
}
/** ⚙ «Leggi figure e soluzioni da»: a button for each table. */
function showSourceSetting() {
    const on = sourcesOn();
    $("setSources").replaceChildren(...SOURCE_NAMES.map((source) => {
        const b = document.createElement("button");
        b.className = "btn btn--small" + (on.includes(source) ? " btn--on" : "");
        b.textContent = source;
        b.title = SOURCES[source];
        b.setAttribute("aria-pressed", String(on.includes(source)));
        b.addEventListener("click", () => { settings.sources = toggleSource(settings.sources, source); saveSettings(); showSettings(); addSharedGoals(); });
        return b;
    }));
}
const sourcesAsked = new Set();
let noNewTable = false; // a server not updated: the older table stands in
const menuSources = () => (noNewTable && sourcesOn().includes("goalsNT") ? [...sourcesOn(), "figures"] : sourcesOn());
/** The figures on the server, from the tables chosen: added to the menu when it opens, each table once. */
async function addSharedGoals() {
    for (const source of ["goalsNT", "figures"]) {
        if (sourcesAsked.has(source) || !menuSources().includes(source))
            continue;
        sourcesAsked.add(source);
        const list = await goalsOf(source);
        if (!list)
            noNewTable = true;
        for (const gl of list ?? []) {
            goals.push(gl);
            goalThumbs.push(goalThumb(gl));
            goalCards.push(goalCard(gl, goals.length - 1));
        }
        showGoalTags(); // before asking the next table: a figure that is there already must not show twice
    }
    showGoalTags();
    updateTotals();
}
/** The numbers of solutions wherever they show: the cards, the challenge, «Risolto!». */
function showTotals() {
    goalCards.forEach(({ el }, i) => showCardCount(el, goals[i]));
    challengeUi();
    solvedInfoUi();
}
/** The numbers of the figures of the tables made like the Unity game's, asked to the database when the menu opens. */
async function updateTotals() {
    if (await counts.countAll([...unityGoals, ...goals.filter((g) => g.source === "goalsNT")]))
        showTotals();
}
/** The tray of pieces, like the board, only once the game starts: hidden under the figure menu and the solution dialog. */
function syncMenu(open = !ui.goalPanel.classList.contains("hidden") || !$("previewPanel").classList.contains("hidden")) {
    document.body.classList.toggle("menu-open", open);
}
function setGoalPanel(open) {
    if (open) {
        select(null);
        ui.jollyPanel.classList.add("hidden");
        $("settingsPanel").classList.add("hidden");
        $("photoPanel").classList.add("hidden");
        $("previewPanel").classList.add("hidden");
    }
    ui.goalPanel.classList.toggle("hidden", !open);
    if (open) {
        showGoalTags();
        updateTags();
        addSharedGoals();
    }
    syncMenu();
    if (open && typeof goalImported === "function")
        goalImported();
    find(document, ".cambar").classList.toggle("hidden", open);
}
/** The Kuedro logo (with the version) and the "work in progress" sticker go away while the figure menu or the solution
 *  dialog lies over them: on a short screen they reach the top bar, and showed through their see-through background. */
function syncLogo() {
    for (const [id, coveredClass] of [["brandLogo", "logo--covered"], ["wip", "wip--covered"]]) {
        const el = $(id), r = el.getBoundingClientRect();
        const covered = ["goalPanel", "previewPanel"].some((panel) => {
            const p = $(panel);
            if (p.classList.contains("hidden"))
                return false;
            const q = p.getBoundingClientRect();
            return q.top < r.bottom && q.bottom > r.top && q.left < r.right && q.right > r.left;
        });
        el.classList.toggle(coveredClass, covered);
    }
}
const logoWatch = new ResizeObserver(syncLogo); // also fires when a panel shows or hides
for (const id of ["goalPanel", "previewPanel"])
    logoWatch.observe($(id));
window.addEventListener("resize", syncLogo);
ui.goalName.textContent = goalLabel(goal);
ui.goalBtn.classList.toggle("hidden", goals.length < 2);
ui.goalBtn.addEventListener("click", () => setGoalPanel(ui.goalPanel.classList.contains("hidden")));
$("goalClose").addEventListener("click", () => setGoalPanel(false));
$("goalChosen").textContent = goalLabel(goal);
$("goalPlay").addEventListener("click", () => startPlay());
// ---- start again: the figure finished, the same game with the pieces laid at its start, with some fewer,
// or from the empty figure («Risolto!» asks which)
/** The pieces already laid when this game started (by the challenge or from the photos); none in a free game. */
const start = { steps: [], locked: false };
const FEWER_KEY = "kuedro.again.fewer";
let fewer = Math.max(1, Math.round(Number(store.get(FEWER_KEY))) || 1); // the player's choice, kept
/** «N pezzi in meno» for this start: at least one piece stays (none is «Da vuoto»); 0 when it cannot be offered. */
const fewerNow = () => Math.min(fewer, Math.max(0, start.steps.length - 1));
/** Starts a game from these pieces, the others in the tray; locked: they cannot be moved. */
function layStart(steps, locked) {
    Object.assign(start, { steps, locked });
    lockedPieces.clear();
    if (locked)
        for (const s of steps)
            lockedPieces.add(s.piece);
    placeLayout(steps);
    forgetMoves();
}
/** The pieces fly to their places one after the other. */
const flyAll = (steps) => steps.forEach((s, i) => viewOf(s.piece).flyIn(0.25 + i * 0.16));
/** The same game again (a challenge keeps its solution), from these pieces. */
function restartWith(steps) {
    select(null);
    layStart(steps, start.locked);
    flyAll(steps);
    countKey = "";
    const n = steps.length, missing = game.pieces.length - n;
    toast(`Si ricomincia con ${n === 1 ? "1 pezzo già messo" : n + " pezzi già messi"}: ${missing === 1 ? "ne manca 1" : "ne mancano " + missing}.`);
}
/** From the empty figure: every piece back to the tray, the challenge over. */
function restart() {
    Object.assign(start, { steps: [], locked: false });
    endChallenge();
    game.clear();
    select(null);
    forgetMoves();
}
/** The choices of «Risolto!»: only the ones that make sense for how this game started. */
function againUi() {
    const n = start.steps.length, k = fewerNow();
    const same = n > 0 && n < game.pieces.length; // with every piece laid it would be finished at once
    $("againAsk").classList.toggle("hidden", !n);
    $("againSame").classList.toggle("hidden", !same);
    $("againSame").textContent = n === 1 ? "Con lo stesso pezzo" : `Con gli stessi ${n} pezzi`;
    $("againFewerRow").classList.toggle("hidden", !k);
    $("againFewer").textContent = k === 1 ? "Con 1 pezzo in meno" : `Con ${k} pezzi in meno`;
    $("againLess").disabled = k <= 1;
    $("againMore").disabled = k >= n - 1;
    $("again").textContent = n ? "Da vuoto" : "Gioca ancora";
    $("again").classList.toggle("btn--accent", !n);
}
$("againSame").addEventListener("click", () => restartWith(start.steps));
$("againFewer").addEventListener("click", () => restartWith(fewerPieces(start.steps, fewerNow())));
$("again").addEventListener("click", restart);
for (const [id, d] of [["againLess", -1], ["againMore", 1]])
    $(id).addEventListener("click", () => {
        fewer = Math.max(1, fewerNow() + d);
        store.set(FEWER_KEY, String(fewer));
        againUi();
    });
// ---- challenge: a solution of the database already laid but for a few pieces. After a figure is
// chosen a dialog shows it first: which solution (its number in the database), how many pieces laid.
const challenge = {
    // pieces laid at the start (the rest to find); older versions kept the pieces missing
    placed: Math.max(0, Math.min(game.pieces.length, store.get("kuedro.challenge.placed") != null ? Number(store.get("kuedro.challenge.placed"))
        : game.pieces.length - (Number(store.get("kuedro.challenge.missing")) || 4))),
    jollyOnly: store.get("kuedro.challenge.jolly") !== "0",
    on: false, last: -1, busy: false, where: "",
    /** the jolly's form in the solution being played */
    jollyForm: null,
    locked: lockedPieces, // the pieces laid at the start: they stay where they are
    get missing() { return game.pieces.length - this.placed; },
};
const preview = {
    index: -1, total: 0, source: "", sol: null, steps: null, jollyForm: null, order: [], seq: 0, busy: false, error: "",
    group: new THREE.Group(), radius: 1, drag: null, yaw: 0, pitch: game.dims[1] === 1 ? 0.95 : 0.45, mats: new Map(),
};
// the order in which the pieces are laid: the first «placed» of it are on the board, the others to find
function shuffleOrder() {
    const o = game.pieces.map((_, i) => i);
    for (let i = o.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [o[i], o[j]] = [o[j], o[i]];
    }
    // the jolly is always the last piece laid: on the board only with all 13
    const jolly = game.jolly;
    preview.order = jolly ? [...o.filter((i) => i !== jolly.index), jolly.index] : o;
}
shuffleOrder();
const laidSet = () => new Set(preview.order.slice(0, challenge.placed));
function challengeUi() {
    const known = goal && counts.known(goal);
    $("chInfo").textContent = goal?.custom ? "Sfida: una soluzione già avviata, con dei pezzi da trovare" : `Sfida: una delle ${known?.total ? fmt(known.total) + " " : ""}soluzioni${ownGoal ? "" : " del database"}, già avviata, con dei pezzi da trovare`;
    $("pvCount").textContent = String(challenge.placed);
    $("pvLess").disabled = challenge.placed <= 0;
    $("pvMore").disabled = challenge.placed >= game.pieces.length;
    $("pvJolly").classList.toggle("btn--on", challenge.jollyOnly);
    $("pvJolly").classList.toggle("hidden", !game.jolly);
    const ok = !!preview.steps && !preview.busy;
    $("pvPlay").disabled = !ok;
    for (const id of ["pvPrev", "pvNext", "pvRandom"])
        $(id).disabled = preview.busy || preview.total < 2;
    $("pvIndex").disabled = preview.busy || preview.total < 2;
    if (document.activeElement !== $("pvIndex"))
        $("pvIndex").value = preview.index >= 0 ? String(preview.index + 1) : "";
    $("pvIndex").max = String(Math.max(1, preview.total));
    $("pvTotal").textContent = preview.total ? `di ${fmt(preview.total)}` + (preview.source === "saved" ? (ownGoal ? "" : " salvate") : " nel database") : "";
    const missing = game.pieces.filter((_, i) => !laidSet().has(i));
    $("pvSource").textContent = !known ? "" : preview.busy && !known.answered ? "Soluzioni esistenti: chiedo al database…" : countText(known);
    $("pvSearch").textContent = searchDoneText();
    $("pvInfo").textContent = preview.busy ? (ownGoal ? "Cerco una soluzione…" : "Chiedo al database…") : preview.error
        || (preview.source === "saved" && !ownGoal ? `${known?.answered ? "Non è nel database" : "Database non raggiungibile"}: una delle soluzioni salvate con il gioco. ` : "")
            + (missing.length === game.pieces.length ? "Nessun pezzo già messo: tutti da trovare, l'aiuto segue questa soluzione."
                : !missing.length ? "Tutti i 13 pezzi già messi: la figura completa, da guardare."
                    : `Da trovare (in trasparenza): ${missing.map((p) => (p.isJolly ? "Jolly" : p.pretty)).join(", ")}.`);
    $("pvGoal").textContent = goalLabel(goal);
    // the jolly of this solution: its form, by name and as a picture
    const jolly = game.jolly;
    const jf = jolly?.forms && preview.jollyForm != null && !preview.busy ? jolly.forms[preview.jollyForm] : null;
    $("pvJollyRow").classList.toggle("hidden", !jf);
    if (jf && jolly?.forms && preview.jollyForm != null) {
        find($("pvJollyCard"), ".card__label").textContent = jf.name;
        const laid = laidSet().has(jolly.index);
        $("pvJollyInfo").textContent = `Jolly usato: forma ${jf.name} (${game.jollyChoice.indexOf(preview.jollyForm) + 1} di ${game.jollyChoice.length}), ${laid ? "già messo, in giallo" : "da trovare"}.`;
    }
}
// whether every solution of the figure was looked for: a setting for the players, always shown in the admin version
const showsSearchDone = () => ADMIN || settings.searchDone;
let searchDone = null; // null: not asked yet
function searchDoneText() {
    if (!goal || !showsSearchDone())
        return "";
    if (!searchDone)
        return "Ricerca: chiedo al server…";
    // the file holds every solution of the game's own figures
    if (goal.layouts && counts.known(goal).origin === "file")
        return statusText({ is: "done" });
    // the search of build.html has its own solutions, apart from the Unity game's table: its number is told too
    const found = inDatabase(goal) && "server" in searchDone && searchDone.server ? ` · ${solutionsWord(ownSolutions(searchDone.server))} trovate da «Crea una figura»` : "";
    return statusText(searchDone) + found;
}
/** Asked each time the dialog opens: the search may go on elsewhere. */
async function updateSearchDone() {
    challengeUi();
    if (!goal || !showsSearchDone() || !previewOpen())
        return;
    searchDone = await searchStatus(encodeFigure(goal.cells));
    challengeUi();
}
const pieceSolCells = (sol, p) => sol && sol[p.isJolly ? "J" : p.name];
function previewMaterial(p) {
    // the jolly always in its yellow, to tell it apart
    const c = p.isJolly ? p.color : mono || p.color;
    const k = c.join();
    if (!preview.mats.has(k))
        preview.mats.set(k, pieceMaterial(c));
    return preview.mats.get(k);
}
const previewGhost = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false });
const previewLine = new THREE.LineBasicMaterial({ color: 0x2a241a, transparent: true, opacity: 0.6 });
/** The pieces of the solution in the dialog: the ones laid in their colour, the ones to find as a ghost. */
function buildPreview() {
    const g = preview.group;
    for (const o of [...g.children]) {
        o.traverse((m) => m.geometry?.dispose());
        g.remove(o);
    }
    if (!preview.sol)
        return;
    const laid = laidSet();
    const inner = new THREE.Group();
    game.pieces.forEach((p, i) => {
        const cells = pieceSolCells(preview.sol, p);
        if (!cells)
            return;
        if (laid.has(i)) {
            const mesh = new THREE.Mesh(pieceGeometry(cells, [0, 0, 0], pieceGap("start"), i + 1), previewMaterial(p));
            if (facePrint && settings.facePrint)
                for (const m of facePrint.on(cells, [0, 0, 0], S, pieceGap("start")))
                    mesh.add(m);
            inner.add(mesh);
        }
        else {
            inner.add(new THREE.Mesh(pieceGeometry(cells, [0, 0, 0], LOOK.gap * S * 2), previewGhost));
            inner.add(new THREE.LineSegments(pieceEdges(cells, [0, 0, 0], S, LOOK.gap * S * 2), previewLine));
        }
    });
    const box = new THREE.Box3();
    for (const c of game.targetCells)
        box.expandByPoint(new THREE.Vector3(c[0], c[1], c[2]).multiplyScalar(S));
    box.expandByScalar(S / 2);
    inner.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-1);
    preview.radius = box.getSize(new THREE.Vector3()).length() / 2;
    g.add(inner);
}
for (const [id, d] of [["pvLess", -1], ["pvMore", 1]])
    $(id).addEventListener("click", () => {
        challenge.placed = Math.max(0, Math.min(game.pieces.length, challenge.placed + d));
        store.set("kuedro.challenge.placed", String(challenge.placed));
        buildPreview();
        challengeUi();
    });
$("pvShuffle").addEventListener("click", () => { shuffleOrder(); buildPreview(); challengeUi(); });
$("pvJolly").addEventListener("click", () => {
    challenge.jollyOnly = !challenge.jollyOnly;
    store.set("kuedro.challenge.jolly", challenge.jollyOnly ? "1" : "0");
    // in a challenge going on, at once
    if (challenge.on && game.jolly)
        game.jolly.allowed = challenge.jollyOnly && challenge.jollyForm != null ? new Set([challenge.jollyForm]) : null;
    countKey = "";
    challengeUi();
    refresh();
});
/** Back to a free game: every jolly form, the stored solution for the hints. */
function endChallenge() {
    if (!challenge.on)
        return;
    challenge.on = false;
    challenge.locked.clear();
    if (game.jolly)
        game.jolly.allowed = null;
    game.goal = goal;
    countKey = "";
}
// The board's counts (section «solutions still possible»); the figures' totals are in `counts`.
const dbCounts = new Map(); // the database's answers to COUNT(*) queries, by SQL
/** The solutions of the Unity game's database for this figure (data/goals.json, from its cache). */
const storedSolutions = () => (goal && (goal.stored || (goal.solution ? [goal.solution] : []))) || [];
/** Shows solution i of the figure in the dialog (null: one at random), from the database or the saved ones. */
async function loadPreview(i = null) {
    if (!goal)
        return;
    const seq = ++preview.seq;
    preview.busy = true;
    preview.error = "";
    challengeUi();
    let sol = null, index = -1, total = 0, source = "db";
    if (preview.source !== "saved") {
        const known = await counts.count(goal);
        if (seq !== preview.seq)
            return;
        showTotals();
        if (known.origin === "database") {
            total = known.total;
            index = i == null ? Math.floor(Math.random() * total) : ((Math.floor(i) % total) + total) % total;
            sol = await counts.solution(goal, index);
        }
    }
    if (seq !== preview.seq)
        return;
    if (!sol) {
        // a player's figure from a link comes without a solution: one is looked for here
        if (goal.custom && !goal.solution) {
            const r = await findSolution(level, goal.cells).result;
            if (seq !== preview.seq)
                return;
            if (r.state === "found")
                goal.solution = r.solution;
        }
        // the server not reached: the solutions saved from the database with the game
        const all = storedSolutions();
        source = "saved";
        total = all.length;
        if (total) {
            index = i == null ? Math.floor(Math.random() * total) : ((Math.floor(i) % total) + total) % total;
            if (i == null && total > 1 && index === preview.index)
                index = (index + 1) % total;
            sol = all[index];
        }
    }
    preview.busy = false;
    const c = sol && challengeFrom(game, sol, 0);
    Object.assign(preview, { sol: c ? sol : null, index, total, source, steps: c ? c.placed : null, jollyForm: c ? c.jollyForm : null });
    if (!total)
        preview.error = goal.custom ? "Non ho trovato una soluzione di questa figura: si può giocare libera." : "Il database non risponde e non ci sono soluzioni salvate di questa figura.";
    else if (!c)
        preview.error = "Questa soluzione del database non si adatta ai pezzi.";
    buildPreview();
    showTotals();
}
function setPreview(open) {
    if (open) {
        setGoalPanel(false);
        setJollyPanel(false);
        $("settingsPanel").classList.add("hidden");
        $("photoPanel").classList.add("hidden");
        select(null);
        // asked again each time it opens: the database may have answered since, or hold more
        if (preview.source !== "db") {
            preview.source = "";
            preview.total = 0;
        }
        if (!preview.sol || preview.source !== "db")
            loadPreview(preview.sol ? preview.index : null);
    }
    $("previewPanel").classList.toggle("hidden", !open);
    syncMenu();
    find(document, ".cambar").classList.toggle("hidden", open);
    document.body.classList.toggle("previewing", open); // the count chip would sit on the dialog
    updateSearchDone();
}
const previewOpen = () => !$("previewPanel").classList.contains("hidden");
$("pvPrev").addEventListener("click", () => loadPreview(preview.index - 1));
$("pvNext").addEventListener("click", () => loadPreview(preview.index + 1));
$("pvRandom").addEventListener("click", () => loadPreview(null));
$("pvIndex").addEventListener("change", () => {
    const n = Math.round(Number($("pvIndex").value));
    if (!(n >= 1)) {
        challengeUi();
        return;
    }
    loadPreview(Math.min(n, preview.total) - 1);
});
$("pvIndex").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter")
    $("pvIndex").blur(); });
$("pvClose").addEventListener("click", () => setPreview(false));
$("pvBack").addEventListener("click", () => { setPreview(false); setGoalPanel(true); });
$("chStart").addEventListener("click", () => setPreview(true));
// turn the figure in the dialog by dragging it
$("pvView").addEventListener("pointerdown", (e) => { preview.drag = { x: e.clientX, y: e.clientY }; $("pvView").setPointerCapture(e.pointerId); });
$("pvView").addEventListener("pointermove", (e) => {
    if (!preview.drag)
        return;
    preview.yaw += (e.clientX - preview.drag.x) * 0.012;
    preview.pitch = Math.max(-1.4, Math.min(1.4, preview.pitch + (e.clientY - preview.drag.y) * 0.012));
    preview.drag = { x: e.clientX, y: e.clientY };
});
for (const ev of ["pointerup", "pointercancel"])
    $("pvView").addEventListener(ev, () => (preview.drag = null));
/** «Gioca»: the solution of the dialog on the board, but for the pieces to find. */
function startChallenge() {
    if (!preview.steps || preview.busy || !goal)
        return;
    const laid = laidSet();
    const placed = preview.steps.filter((s) => laid.has(s.piece.index));
    const missing = preview.steps.filter((s) => !laid.has(s.piece.index)).map((s) => s.piece);
    const where = preview.source === "db" ? `soluzione n. ${fmt(preview.index + 1)} di ${fmt(preview.total)} del database`
        : goal.custom ? "una soluzione della tua figura"
            : ownGoal ? `soluzione n. ${fmt(preview.index + 1)} di ${fmt(preview.total)}`
                : "database non raggiungibile: soluzione salvata" + (preview.total > 1 ? ` ${preview.index + 1} di ${preview.total}` : "");
    endChallenge();
    game.goal = { ...goal, solution: preview.sol }; // the hints follow this solution
    challenge.on = true;
    challenge.where = where;
    challenge.last = preview.index;
    challenge.jollyForm = preview.jollyForm;
    if (game.jolly) {
        game.jolly.allowed = challenge.jollyOnly && preview.jollyForm != null ? new Set([preview.jollyForm]) : null;
        // a jolly left in the tray starts in the form of the solution when only that one is allowed
        if (game.jolly.allowed && preview.jollyForm != null && !placed.some((s) => s.piece === game.jolly)) {
            game.setJollyForm(preview.jollyForm);
            viewOf(game.jolly).rebuild();
        }
    }
    layStart(placed, true);
    flyAll(placed);
    setPreview(false);
    countKey = "";
    const n = missing.length;
    // the tray at the first piece to find
    const card = trayCards.find((t) => t.piece === missing[0]);
    if (card)
        setTimeout(() => card.el.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }), 300);
    toast(`Sfida (${where}): ${n === 0 ? "tutti i pezzi messi" : n === 1 ? "manca 1 pezzo" : "mancano " + n + " pezzi"}${n < game.pieces.length ? ` (${missing.map(pieceLabel).join(", ")})` : ""}.`, 5000);
}
$("pvPlay").addEventListener("click", () => startChallenge());
challengeUi();
// controls: "bottoni" (pads) or "gesti" (mouse: drag to move, right-drag to rotate).
// ?controls=gesti|bottoni; the last choice is kept; the default is gesti (on a phone too).
const CONTROLS = ["bottoni", "gesti"];
const hasMouse = window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches; // also a touch laptop with a mouse
let controlsMode = [new URLSearchParams(location.search).get("controls"), store.get("kuedro.controls"), profile?.controls].find((m) => CONTROLS.includes(m ?? "")) || "gesti";
const gestures = () => controlsMode === "gesti";
function applyControls() {
    document.body.classList.toggle("gestures", gestures());
    $("ctlButtons").classList.toggle("btn--on", !gestures());
    $("ctlGestures").classList.toggle("btn--on", gestures());
}
for (const [id, m] of [["ctlButtons", "bottoni"], ["ctlGestures", "gesti"]])
    $(id).addEventListener("click", () => {
        controlsMode = m;
        store.set("kuedro.controls", m);
        applyControls();
        toast(!gestures() ? "Comandi: bottoni." : hasMouse ? "Comandi: gesti. Trascina i pezzi con il mouse, tasto destro per ruotare."
            : "Comandi: gesti. Trascina i pezzi con un dito, ruotali con due dita.");
    });
applyControls();
// colour of the pieces
const colorPick = $("colorPick"), colorMulti = $("colorMulti");
function applyColors() {
    for (const v of views)
        v.setColor(pieceColor(v.piece));
    const paint = (t, c) => { t.mesh.material.color.setRGB(c[0], c[1], c[2]); t.mesh.material.emissive.setRGB(c[0], c[1], c[2]); };
    for (const ft of formThumbs)
        paint(ft, mono || ft.mesh.userData.color);
    for (const gt of goalThumbs)
        paint(gt, mono || [0.86, 0.7, 0.5]);
    colorPick.value = colorHex(mono || LOOK.color || [0.88, 0.11, 0.16]);
    colorMulti.classList.toggle("btn--on", !mono);
}
colorPick.addEventListener("input", () => {
    mono = parseColor(colorPick.value);
    store.set("kuedro.color." + LOOK_NAME, colorPick.value);
    applyColors();
});
colorMulti.addEventListener("click", () => {
    mono = mono ? null : LOOK.color || parseColor(colorPick.value);
    store.set("kuedro.color." + LOOK_NAME, mono ? colorHex(mono) : "multi");
    applyColors();
});
applyColors();
// ---- settings panel
function setSettingsPanel(open) {
    if (open) {
        setGoalPanel(false);
        setJollyPanel(false);
        setPhotoPanel(false);
        $("previewPanel").classList.add("hidden");
    }
    $("settingsPanel").classList.toggle("hidden", !open);
    find(document, ".cambar").classList.toggle("hidden", open);
}
$("settingsBtn").addEventListener("click", () => setSettingsPanel($("settingsPanel").classList.contains("hidden")));
$("settingsClose").addEventListener("click", () => setSettingsPanel(false));
function applyShadows() {
    const on = settings.shadows;
    renderer.shadowMap.enabled = on;
    if (key)
        key.castShadow = on;
    spot.castShadow = on && !!LOOK.spotShadow;
    const floor = scene.getObjectByName("shadowFloor");
    if (floor)
        floor.visible = on;
    scene.traverse((o) => { const mat = o.material; if (mat)
        for (const m of [].concat(mat))
            m.needsUpdate = true; });
}
function applyBackground() {
    renderer.setClearColor(rgb(parseColor(settings.bg) ?? LOOK.background), 1);
    $("bgPick").value = settings.bg || colorHex(LOOK.background);
    $("bgDefault").classList.toggle("btn--on", !settings.bg);
    const now = $("bgPick").value.toLowerCase();
    for (const b of kids($("bgSwatches")))
        b.classList.toggle("swatch--on", !!settings.bg && b.dataset.bg === now);
    document.body.style.background = $("bgPick").value; // the page behind the canvas too
}
function applyLight() {
    setLight(settings.light, settings.lightColor);
    selLight.color.set(settings.lightColor);
    $("lightPick").value = settings.lightColor;
    $("lightDefault").classList.toggle("btn--on", settings.lightColor === WHITE);
}
function applyLogo() {
    setLogoColor(settings.logoColor);
    $("logoPick").value = settings.logoColor;
    $("logoDefault").classList.toggle("btn--on", settings.logoColor === LOGO_GOLD);
}
function applyHints() {
    $("hint").classList.toggle("hidden", settings.hints === HINT.none);
    for (const b of kids($("setHints")))
        b.classList.toggle("btn--on", Number(b.dataset.level) === settings.hints);
    if (settings.hints === HINT.none)
        clearHint();
}
function showSettings() {
    document.body.classList.toggle("nohelp", !settings.help);
    for (const [id, k] of TOGGLES) {
        $(id).textContent = settings[k] ? "Sì" : "No";
        $(id).classList.toggle("btn--on", settings[k]);
    }
    for (const [id, k] of SPEED_SLIDERS) {
        $(id).value = String(settings[k]);
        $(id + "Out").textContent = Number(settings[k]).toLocaleString("it-IT") + "×";
    }
    for (const [id, k] of [...GAP_SLIDERS, ...BEVEL_SLIDERS, ...LIGHT_SLIDERS]) {
        $(id).value = String(settings[k]);
        $(id + "Out").textContent = settings[k] + "%";
    }
    for (const [id, k] of CHOICE_SEGS)
        for (const b of kids($(id)))
            b.classList.toggle("btn--on", b.dataset.v === settings[k]);
    showSourceSetting();
    showTagSetting();
    showGoalTags();
    updateTags();
    applyBevel();
    applyFacePrint();
    applyScreen();
    showOverlap();
    applyBackground();
    applyLight();
    applyLogo();
    applyHints();
}
// the rows of ⚙: element id and the setting it shows
const CHOICE_SEGS = [["setZoomBtns", "zoomBtns"], ["setEmptyCells", "emptyCells"]];
const BEVEL_SLIDERS = [["setBevel", "bevel"], ["setBevelFixed", "bevelFixed"]];
const GAP_SLIDERS = [["setGapStart", "gapStart"], ["setGapMove", "gapMove"], ["setGapFixed", "gapFixed"]];
const LIGHT_SLIDERS = [["setLight", "light"]];
const SPEED_SLIDERS = [["setSens", "sens"], ["setViewSpeed", "viewSpeed"]];
const TOGGLES = [["setShadows", "shadows"], ["setHelp", "help"], ["setZones", "zones"], ["setArrows", "arrows"], ["setOutToTray", "outToTray"], ["setSkipTurns", "skipTurns"], ["setClickOut", "clickOut"], ["setZonesOne", "zonesOne"], ["setSelFrame", "selFrame"], ["setShowOverlap", "showOverlap"], ["setFreeOnDrop", "freeOnDrop"], ["setReactions", "reactions"], ["setSolCount", "solCount"], ["setSolLocal", "solLocal"], ["setSearchDone", "searchDone"], ["setBevelRound", "bevelRound"], ["setFacePrint", "facePrint"], ["setTagTabs", "tagTabs"], ["setProgress", "progress"]];
for (const [id, k] of TOGGLES)
    $(id).addEventListener("click", () => {
        settings[k] = !settings[k];
        saveSettings();
        if (k === "shadows")
            applyShadows();
        if (k === "solCount" || k === "solLocal") {
            countKey = "";
            countSolutions();
        }
        if (k === "searchDone")
            updateSearchDone();
        if (k === "facePrint")
            buildPreview();
        showSettings();
    });
for (const [id, k] of GAP_SLIDERS)
    $(id).addEventListener("input", () => {
        settings[k] = Number($(id).value);
        saveSettings();
        showSettings();
        for (const v of views)
            v.rebuild(); // the tray's pictures too
        buildPreview();
    });
for (const [id, k] of [...BEVEL_SLIDERS, ...LIGHT_SLIDERS, ...SPEED_SLIDERS])
    $(id).addEventListener("input", () => { settings[k] = Number($(id).value); saveSettings(); showSettings(); });
// some browsers send "input" while picking, others only "change" when the picker closes
for (const ev of ["input", "change"])
    $("bgPick").addEventListener(ev, () => { settings.bg = $("bgPick").value; saveSettings(); applyBackground(); });
for (const b of kids($("bgSwatches")))
    b.addEventListener("click", () => { settings.bg = b.dataset.bg ?? ""; saveSettings(); applyBackground(); });
$("bgDefault").addEventListener("click", () => { settings.bg = ""; saveSettings(); applyBackground(); });
for (const ev of ["input", "change"])
    $("lightPick").addEventListener(ev, () => { settings.lightColor = lightColor($("lightPick").value); saveSettings(); applyLight(); });
$("lightDefault").addEventListener("click", () => { settings.lightColor = WHITE; saveSettings(); applyLight(); });
for (const ev of ["input", "change"])
    $("logoPick").addEventListener(ev, () => { settings.logoColor = logoColor($("logoPick").value); saveSettings(); applyLogo(); });
const printBox = createPrintBox({ sides: "setPrintSides", what: "setPrintWhat", text: "setPrintText", button: "btn btn--small", on: "btn--on" }, () => { settings.print = printBox.code(); saveSettings(); applyFacePrint(); });
$("logoDefault").addEventListener("click", () => { settings.logoColor = LOGO_GOLD; saveSettings(); applyLogo(); });
for (const [id, k] of CHOICE_SEGS)
    for (const b of kids($(id)))
        b.addEventListener("click", () => { settings[k] = b.dataset.v ?? ""; saveSettings(); showSettings(); });
for (const b of kids($("setHints")))
    b.addEventListener("click", () => { settings.hints = Number(b.dataset.level); saveSettings(); showSettings(); });
$("setReset").addEventListener("click", () => {
    if (admin) {
        admin.reset();
        return;
    }
    fixed.under(() => Object.assign(settings, BASE_SETTINGS));
    saveSettings();
    applyShadows();
    countSolutions();
    showSettings();
    toast("Impostazioni ripristinate.");
});
// ---- profiles: the reduced panel (?profile=) and the admin version (?admin=1), see js/profiles.js
const setRows = [...document.querySelectorAll("#settingsPanel .setrow[data-set]")];
/** Hides the section titles with no row left under them («Ripristina» alone does not keep one). */
function tidySections() {
    for (const h of document.querySelectorAll("#settingsPanel .settings__body > h3")) {
        let n = h.nextElementSibling, any = false;
        for (; n && n.tagName !== "H3"; n = n.nextElementSibling)
            if (n.matches(".setrow[data-set]:not([data-set=reset])") && !n.classList.contains("hidden"))
                any = true;
        h.classList.toggle("hidden", !any);
    }
}
if (reduced && profile) {
    const keep = new Set([...profile.panel, "reset"]);
    for (const r of setRows)
        r.classList.toggle("hidden", !keep.has(r.dataset.set ?? ""));
    tidySections();
    $("profileBar").textContent = `Profilo «${profile.name}»`;
    $("profileBar").classList.remove("hidden");
}
/** Everything the settings change, in the game and in the panel: many changed at once. */
function showAllSettings() {
    tidySettings();
    applyColors();
    applyControls();
    applyShadows();
    for (const v of views)
        v.rebuild();
    buildPreview();
    showSettings();
    countKey = "";
    countSolutions();
}
/** The profile the admin is making: the settings changed from the defaults, the colour, the controls, the rows ticked. */
function currentProfile(name) {
    const out = {};
    for (const k of Object.keys(SETTINGS))
        if (generalSetting(k) !== byName(SETTINGS)[k])
            out[k] = generalSetting(k);
    return {
        name, settings: out, color: String(generalSetting("color")), controls: String(generalSetting("controls")),
        panel: setRows.filter((r) => find(r, ".admin__pick")?.checked).map((r) => r.dataset.set ?? "").filter((k, i, a) => a.indexOf(k) === i),
    };
}
if (ADMIN) {
    $("adminBox").classList.remove("hidden");
    document.body.classList.add("admin");
    const seen = new Set();
    for (const r of setRows) {
        const k = r.dataset.set ?? "";
        if (k === "reset" || seen.has(k))
            continue; // one tick per setting (the background has two rows)
        seen.add(k);
        const box = document.createElement("input");
        box.type = "checkbox";
        box.className = "admin__pick";
        box.title = "I giocatori con il profilo possono cambiarla";
        box.setAttribute("aria-label", "Visibile nel profilo: " + k);
        box.addEventListener("change", () => saveEditing());
        r.prepend(box);
    }
    let [inTable, inFile] = await Promise.all([tableProfiles(), fileProfiles()]);
    /** The profiles everyone has: the server's table, and the file for the ones it lacks. */
    let shared = {};
    function setTable(table) { inTable = table; shared = { ...inFile, ...table }; }
    setTable(inTable);
    const all = () => ({ ...shared, ...localProfiles() });
    const status = (t) => { $("adStatus").textContent = t; };
    /** The profile the changes go into. */
    let editing = profile?.name ?? DEFAULT_PROFILE;
    function setEditing(name) {
        editing = name;
        $("adName").value = name;
        $("adEditing").textContent = name === DEFAULT_PROFILE ? `«${name}»: la versione semplice` : `«${name}»`;
        fillList();
    }
    function fillList() {
        const sel = $("adProfiles"), mine = localProfiles();
        sel.textContent = "";
        for (const n of Object.keys(all())) {
            const o = document.createElement("option");
            o.value = n;
            o.textContent = n + (mine[n] ? "" : " (condiviso)");
            sel.append(o);
        }
        sel.value = editing;
    }
    /** Saves the settings of now in the profile being edited; the choices played with it here give way. */
    function saveEditing() {
        const ok = saveLocalProfile(currentProfile(editing));
        if (ok)
            clearOwnChoices(editing, OWN_KEYS);
        status(ok ? `Salvato in «${editing}» in questo browser: ricarica il gioco per vederlo. «Pubblica per tutti» lo dà a tutti.`
            : "Questo browser non salva niente (navigazione privata?).");
        fillList();
        return ok;
    }
    const tick = (panel) => {
        for (const b of document.querySelectorAll(".admin__pick"))
            b.checked = panel.includes(b.closest(".setrow")?.dataset.set ?? "");
    };
    /** Puts settings, colour and controls in the panel and in the game; what is fixed for this figure stays. */
    function show(p, from) {
        fixed.under(() => {
            Object.assign(settings, from);
            for (const [k, v] of Object.entries(p.settings || {}))
                if (k in SETTINGS && typeof v === typeof byName(SETTINGS)[k] && (!CHOICES[k] || CHOICES[k].includes(v)))
                    byName(settings)[k] = v;
            if (p.color)
                mono = p.color === "multi" ? null : parseColor(p.color) || mono;
            if (p.controls && CONTROLS.includes(p.controls))
                controlsMode = p.controls;
        });
        showAllSettings();
    }
    /** Opens a profile to edit it. */
    function edit(name) {
        const p = all()[name];
        if (!p)
            return;
        show(p, SETTINGS);
        tick(p.panel || DEFAULT_PANEL);
        setEditing(name);
    }
    admin = {
        changed() { saveFixed(); saveEditing(); },
        // back to the shared profile; one that is only in this browser goes back to how it was opened
        reset() {
            if (shared[editing]) {
                deleteLocalProfile(editing);
                clearOwnChoices(editing, OWN_KEYS);
                edit(editing);
            }
            else {
                show({}, BASE_SETTINGS);
                saveEditing();
            }
            status(`«${editing}» ripristinato.`);
        },
    };
    // once published, the copy of this browser is no longer needed: from then on it follows the shared one
    if (shared[editing] && JSON.stringify(localProfiles()[editing]) === JSON.stringify(shared[editing]))
        deleteLocalProfile(editing);
    tick(profile?.panel || DEFAULT_PANEL);
    setEditing(editing);
    $("adLoad").addEventListener("click", () => {
        edit($("adProfiles").value);
        status(`Caricato «${editing}»: le modifiche vanno lì.`);
    });
    $("adSave").addEventListener("click", () => {
        const name = $("adName").value.trim().replace(/[^\w\- àèéìòù]/gi, "").slice(0, 40).trim();
        if (!name) {
            status("Scrivi un nome per il profilo.");
            return;
        }
        setEditing(name);
        saveEditing();
    });
    /** Why the server did not take a change, for the admin. */
    const WHY = {
        old: "il server va aggiornato e riavviato (non ha ancora la tabella watermarksNT)", refused: "non hai il permesso",
        invalid: "il server non accetta questo nome o un valore", silent: "il server non risponde",
    };
    let toDelete = ""; // a profile of everyone goes away at the second press
    $("adProfiles").addEventListener("change", () => { toDelete = ""; });
    $("adDelete").addEventListener("click", async () => {
        const n = $("adProfiles").value;
        const gone = (text) => { if (n === editing)
            edit(all()[n] ? n : DEFAULT_PROFILE);
        else
            fillList(); status(text); };
        if (localProfiles()[n]) {
            deleteLocalProfile(n);
            gone(`Eliminato «${n}» da questo browser.` + (shared[n] ? " Resta quello di tutti." : ""));
        }
        else if (!inTable[n])
            status(`«${n}» sta in data/profiles.json: si toglie solo da lì, su GitHub.`);
        else if (toDelete !== n) {
            toDelete = n;
            status(`«${n}» è di tutti: tocca ancora «Elimina» per toglierlo dal database.`);
            return;
        }
        else {
            const now = await removeProfile(n);
            if (typeof now === "string")
                status(`«${n}» non è stato eliminato: ${WHY[now]}.`);
            else {
                setTable(now);
                gone(`Eliminato «${n}» dal database.` + (inFile[n] ? " Ora vale quello di data/profiles.json." : ""));
            }
        }
        toDelete = "";
    });
    $("adLink").addEventListener("click", () => {
        const p = currentProfile(editing);
        // the name when everyone has this very profile, otherwise the profile itself in the link
        const same = shared[editing] && JSON.stringify(shared[editing]) === JSON.stringify(p);
        const url = new URL(location.pathname, location.href);
        url.search = "?profile=" + (same ? encodeURIComponent(editing) : encodeProfile(p)); // base64url: nothing to escape
        // the link shows at once; the copy may be refused or wait for a permission
        status(url.href);
        $("adStatus").dataset.link = url.href;
        navigator.clipboard?.writeText(url.href).then(() => status("Link copiato: " + url.href), () => { });
    });
    /** The file of the profiles, with all those of everyone and the one being edited in it. */
    const newSharedFile = () => JSON.stringify({ ...shared, [editing]: currentProfile(editing) }, null, 2) + "\n";
    function download() {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([newSharedFile()], { type: "application/json" }));
        a.download = "profiles.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    $("adPublish").addEventListener("click", async (e) => {
        const button = e.currentTarget, p = currentProfile(editing), text = JSON.stringify(p);
        button.disabled = true;
        status(`Salvo «${p.name}» nel database…`);
        const now = await sendProfile(p);
        button.disabled = false;
        if (typeof now === "string") {
            status(`«${p.name}» non è nel database: ${WHY[now]}. Le modifiche restano in questo browser.`);
            return;
        }
        setTable(now);
        // the copy of this browser gives way, unless it was changed meanwhile
        if (JSON.stringify(localProfiles()[p.name]) === text)
            deleteLocalProfile(p.name);
        clearOwnChoices(p.name, OWN_KEYS);
        fillList();
        status(`«${p.name}» è nel database: vale per tutti, da adesso.`);
    });
    $("adExport").addEventListener("click", () => {
        download();
        status("Scaricato profiles.json: è la copia di riserva, per i profili che non sono nel database (web-src/data/ su GitHub).");
    });
}
// ---- the figure's own options: fixed for it in the admin version, for everyone, on the server (the column opts of
// goalsNT, js/level-options.js). They hold over the settings of the player and of the profile while it is played.
const rowsOf = (k) => setRows.filter((r) => r.dataset.set === k);
/** Marks the rows of the fixed settings: the player cannot change them. */
function showFixed() {
    for (const r of setRows) {
        const on = fixed.has(r.dataset.set ?? "");
        r.classList.toggle("setrow--fixed", on);
        r.inert = on && !ADMIN;
        r.title = on ? "Fissa per questa figura" : "";
        const pin = r.querySelector(".admin__pin");
        pin?.setAttribute("aria-pressed", String(on));
        pin?.classList.toggle("btn--on", on);
    }
    const n = fixed.keys.length;
    $("adLevel").textContent = levelRow ? `«${levelRow.name}»: ${n === 1 ? "1 opzione fissa" : n ? `${n} opzioni fisse` : "nessuna opzione fissa"}`
        : levelRow === null ? `«${goalLabel(goal)}» non è in goalsNT: per darle opzioni sue salvala prima in «Crea una figura»` : "Il server non ha ancora risposto";
}
if (goal && sourcesOn().includes("goalsNT"))
    newGoals().then((table) => {
        levelRow = table.get(codeOf(goal)) ?? null;
        const inAddress = new URLSearchParams(location.search); // a setting of the address wins for this visit
        const some = Object.entries(levelRow?.opts ?? {}).filter(([k, v]) => (k === "print" || !inAddress.has(k)) && fixed.fix(k, v));
        if (some.length)
            showAllSettings();
        else
            applyFacePrint();
        showFixed();
    }).catch(() => { $("adLevel").textContent = "Il server non risponde: le opzioni della figura non si possono cambiare"; });
else
    $("adLevel").textContent = "La tabella goalsNT è spenta («Leggi figure e soluzioni da»)";
/** Sends changed options of the figure; null takes one off. */
async function sendOptions(opts) {
    if (!goal || !levelRow)
        return;
    const now = await changeGoal(codeOf(goal), { opts });
    $("adStatus").textContent = now?.opts ? `Salvato per «${levelRow.name}», per tutti.`
        : now ? "Il server va aggiornato: l'opzione vale solo adesso, qui." : "Il server non l'ha presa: l'opzione vale solo adesso, qui.";
    if (now?.opts)
        levelRow.opts = readOpts(now.opts);
}
/** The fixed settings just changed in the panel go to the figure, once the hand stops. */
let fixedTimer = 0;
function saveFixed() {
    clearTimeout(fixedTimer);
    fixedTimer = window.setTimeout(() => {
        const changed = fixed.keys.filter((k) => fixed.value(k) !== levelRow?.opts?.[k]);
        if (changed.length)
            void sendOptions(Object.fromEntries(changed.map((k) => [k, fixed.value(k)])));
    }, 500);
}
if (ADMIN)
    for (const k of new Set(setRows.map((r) => r.dataset.set ?? ""))) {
        if (!canBeFixed(k) || fixed.value(k) === undefined)
            continue;
        const pin = document.createElement("button");
        pin.className = "btn btn--small admin__pin";
        pin.textContent = "📌";
        pin.title = "Fissa per questa figura: vale per tutti quando la giocano, al posto dell'impostazione generale";
        pin.setAttribute("aria-label", "Fissa per questa figura: " + k);
        pin.addEventListener("click", () => {
            if (!levelRow) {
                $("adStatus").textContent = $("adLevel").textContent;
                return;
            }
            if (fixed.has(k)) {
                fixed.free(k);
                void sendOptions({ [k]: null });
                showAllSettings();
            }
            else {
                fixed.fix(k, fixed.value(k));
                void sendOptions({ [k]: fixed.value(k) });
            }
            showFixed();
        });
        rowsOf(k)[0].append(pin);
    }
showFixed();
// ---- photos of a real board: the cells that hold a piece, then whether a whole solution keeps them
// One photo from above per layer of the figure (a flat figure has one); a layer without a photo is a
// plain grid whose cells are marked by hand. The answer comes from one search over the whole figure:
// every piece either all on the cells built or all on the empty ones (partialProblem).
const targetKeys = new Set(game.targetCells.map((c) => c.join()));
const layers = [...new Set(game.targetCells.map((c) => c[1]))].sort((a, b) => a - b).map((y) => {
    const cs = game.targetCells.filter((c) => c[1] === y), xs = cs.map((c) => c[0]), zs = cs.map((c) => c[2]);
    const GX = Math.min(...xs), GZ = Math.min(...zs);
    return { y, GX, GZ, GW: Math.max(...xs) - GX + 1, GH: Math.max(...zs) - GZ + 1, keys: new Set(cs.map((c) => c.join())),
        img: null, data: null, corners: [], turn: 0, real: false };
});
// Figures on more levels: photos taken at an angle ("3/4"), each with the 4 corners of the figure's base
// marked on the table; the figure is rebuilt from all of them (carve), a tap on a cube's dot corrects it.
const multi = layers.length > 1;
const allX = game.targetCells.map((c) => c[0]), allZ = game.targetCells.map((c) => c[2]);
const BX = Math.min(...allX), BZ = Math.min(...allZ), BW = Math.max(...allX) - BX + 1, BD = Math.max(...allZ) - BZ + 1;
const BY = layers[0].y, BH = layers[layers.length - 1].y - BY + 1;
const BASE = [[0, 0], [BW, 0], [BW, BD], [0, BD]]; // clockwise seen from above
const cubes = game.targetCells.map((c) => ({ key: c.join(), at: [c[0] - BX, c[1] - BY, c[2] - BZ] }));
/** The state of «Da una foto». */
const photo = {
    auto: false, mode: (multi ? "view" : "layer"), vi: 0, views: [], at: 0,
    /** cells (keys) hidden in the photos, and the ones with a piece */
    maybe: new Set(), filled: new Set(),
    layouts: [], li: -1, drag: -1, scale: 1, verdict: "",
    /** the last check laid at least a piece: there is something to play */
    recognised: false,
    solution: null, busy: false, worker: null, seq: 0,
};
const lay = () => layers[photo.at];
const pc = $("photoCanvas"), pctx = pc.getContext("2d");
/** Grid size inside the four corners, as the photo sees it (a quarter turn swaps the sides). */
const quadSize = (l = lay()) => (l.turn % 2 ? [l.GH, l.GW] : [l.GW, l.GH]);
/** The board cell under the quad cell (a, b) of a layer. */
function cellOf(a, b, l = lay()) {
    const t = l.turn, [qw, qh] = quadSize(l);
    const [x, z] = t === 0 ? [a, b] : t === 1 ? [b, qw - 1 - a] : t === 2 ? [qw - 1 - a, qh - 1 - b] : [qh - 1 - b, a];
    return [l.GX + x, l.y, l.GZ + z];
}
const view = () => photo.views[photo.vi];
/** The camera of a photo at an angle: its base corners (turned) give the base plane, then the heights. */
function viewCamera(v) {
    const base = v.corners.map((_, i) => BASE[(i + v.turn) % 4]);
    const H = homography(base, v.corners);
    return H && cameraFromBase(H, v.img.width, v.img.height, v.fScale, [BW, BD]);
}
/** The figure from all the photos at an angle: the cubes every photo sees on the pieces' colour. */
function rebuildFromViews() {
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
function addView(url) {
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
            $("photoStatus").textContent = "Cerco gli angoli…";
            setTimeout(() => {
                photo.auto = autoView(view());
                if (photo.auto) {
                    matchTurn(view());
                    toast("Angoli trovati da soli: controllali (trascina i pallini numerati).", 4500);
                }
                rebuildFromViews();
                resolve(true);
            }, 30);
        };
        img.onerror = () => { toast("Non riesco ad aprire la foto."); resolve(false); };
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
function photoChanged() {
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
function blankLayer(l) {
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
function setPhotoPanel(open) {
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
    $("photoHelp").textContent = "Figura su più livelli: fotografala di tre quarti, da 2 o 3 angoli diversi. In ogni foto porta i 4 pallini sugli angoli della base della figura, sul tavolo, in senso orario visti dall'alto: il riquadro giallo deve coincidere con la figura («Prospettiva» lo regola), i pallini verdi sono i cubetti con un pezzo. Tocca un pallino per correggere il suo cubetto (vuoto → con un pezzo → nascosto). Poi «Controlla» e «▶ Gioca con questi pezzi».";
    $("photoPick").textContent = "Aggiungi foto 3/4";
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
function drawLayers() {
    const vbox = $("photoViews");
    vbox.classList.toggle("hidden", !photo.views.length);
    vbox.innerHTML = "";
    photo.views.forEach((v, i) => {
        const b = document.createElement("button");
        b.className = "btn btn--small" + (photo.mode === "view" && i === photo.vi ? " btn--on" : "");
        b.textContent = `📷 Foto ${i + 1}`;
        b.addEventListener("click", () => { photo.mode = "view"; photo.vi = i; drawLayers(); drawPhoto(); });
        vbox.appendChild(b);
    });
    const none = multi && !view(); // a figure on more levels before its first photo
    $("photoInvert").classList.toggle("hidden", multi);
    for (const id of ["photoTurn", "photoDetect", "photoReset"])
        $(id).classList.toggle("hidden", none);
    $("photoFocalRow").classList.toggle("hidden", !(multi && view()));
    $("photoReset").textContent = multi ? "Togli foto" : "Pulisci";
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
    pctx.fillText("Aggiungi una foto di tre quarti della figura", w / 2, h / 2 - 6);
    pctx.fillText("(meglio 2 o 3, da angoli diversi)", w / 2, h / 2 + 16);
    photoStatus();
}
function loadPhoto(url) {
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
            $("photoStatus").textContent = "Cerco gli angoli…";
            setTimeout(() => {
                photo.auto = autoLayer(l);
                if (photo.auto)
                    toast("Angoli trovati da soli: controllali (trascina i pallini numerati).", 4500);
                detectPhoto();
                resolve(true);
            }, 30);
        };
        img.onerror = () => { toast("Non riesco ad aprire la foto."); resolve(false); };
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
const cubeCorners = cubes.map((c) => [0, 1].flatMap((dx) => [0, 1].flatMap((dy) => [0, 1].map((dz) => [c.at[0] + dx, c.at[1] + dy, c.at[2] + dz]))));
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
function detectPhoto() {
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
function drawPhoto() {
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
    yes: "Sì: c'è una soluzione che tiene i pezzi come nella foto",
    yesIf: "Sì, se i cubetti nascosti sono come nella soluzione: quelli che servono pieni sono sul tavolo",
    no: "No: con i pezzi messi così la figura non si può completare",
    cells: "Le caselle segnate non si coprono con i pezzi: controlla le caselle",
    unknown: "Non lo so: la ricerca è troppo lunga",
    busy: "Cerco una soluzione…",
};
function photoStatus() {
    const n = photo.filled.size, nm = photo.maybe.size;
    const odd = !nm && n % 5 && n % 5 !== 4 ? " (i pezzi hanno 5 caselle, il quadrato 4: forse ne manca qualcuna)" : "";
    const hidden = nm ? ` · nascosti (gialli, pieni o vuoti): ${nm}` : "";
    const many = photo.layouts.length > 1 && photo.li >= 0 ? ` · disposizione ${photo.li + 1} di ${photo.layouts.length}${photo.layouts.length >= 60 ? "+" : ""}` : "";
    const v = photo.verdict === "yes" && nm ? "yesIf" : photo.verdict;
    $("photoStatus").textContent = `${multi ? "Cubetti" : "Caselle"} con un pezzo: ${n}${hidden}${odd}${v ? " · " + VERDICT[v] : ""}${many}`;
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
function cubeAt(v, x, y) {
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
/** Puts these placements on the board, every other piece in the tray. */
function placeLayout(list) {
    clearHint();
    history.begin(); // one step to undo
    for (const p of game.pieces)
        if (p.onBoard)
            game.toTray(p);
    for (const s of list) {
        const p = s.piece;
        if (p.isJolly && s.formIndex != null && s.formIndex !== p.formIndex) {
            game.setJollyForm(s.formIndex);
            viewOf(p).rebuild();
        }
        p.pos = s.pos.slice();
        p.rot = s.rot;
        p.onBoard = true;
    }
    game.emit();
    history.end();
}
/** One search: a whole solution keeping what was built, in a worker; the answer and a layout shown. */
function checkPhoto() {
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
            const w = (photo.worker = new Worker(new URL("./count-worker.js?v=2c80a50e1f", import.meta.url), { type: "module" }));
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
function startPlay() {
    setPhotoPanel(false);
    setGoalPanel(false);
    const n = game.pieces.filter((p) => p.onBoard).length;
    if (photo.verdict && photo.verdict !== "busy") {
        const v = VERDICT[photo.verdict === "yes" && photo.maybe.size ? "yesIf" : photo.verdict];
        toast(`${n} ${n === 1 ? "pezzo" : "pezzi"} dal gioco vero sul tavolo. ${v}.`, 5000);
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
function goalImported() {
    const play = $("goalPlay");
    play.disabled = !photo.recognised;
    play.title = photo.recognised ? "Gioca con i pezzi riconosciuti nelle foto" : "Si accende quando i pezzi sono riconosciuti dalle foto";
    const el = $("goalImported"), n = game.pieces.filter((p) => p.onBoard).length;
    const v = photo.verdict && photo.verdict !== "busy" ? VERDICT[photo.verdict === "yes" && photo.maybe.size ? "yesIf" : photo.verdict] : "";
    el.textContent = v ? `Dalle foto: ${n} ${n === 1 ? "pezzo" : "pezzi"} · ${v}`
        : "«Gioca» si accende quando i pezzi sono riconosciuti dalle foto. Senza foto: «Sfida», o ✕ per giocare libero.";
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
    toast(`Disposizione ${photo.li + 1} di ${photo.layouts.length}: ${r.count > 0 ? "si può completare" : r.complete ? "così non si può completare" : "completabile: non so"}.`, 4500);
    photoStatus();
});
$("photoSolve").addEventListener("click", () => {
    if (!photo.solution)
        return;
    placeLayout(photo.solution);
    setPhotoPanel(false);
    toast("La soluzione completa: i pezzi nuovi sono quelli che mancavano.", 4500);
});
window.addEventListener("resize", () => { if (!$("photoPanel").classList.contains("hidden"))
    drawPhoto(); });
function solvedInfoUi() {
    const known = goal && counts.known(goal);
    ui.solvedInfo.textContent = known?.total ? `${goalLabel(goal)} · ${solutionsWord(known.total)}${known.origin === "file" ? "" : " nel database"}` : "";
}
solvedInfoUi();
// ------------------------------------------------------------------ solutions still possible
// Counted in a worker (Unity: notifyMaxHints, the count of stored solutions with the pieces placed).
// Here every solution counts, with any jolly form: the database holds only part of them.
const COUNT_STEPS = 2500000; // search steps before giving up: then "più di N"
let counter = null, countId = 0, countTimer, countKey = "";
function showCount(text, cls = "") {
    ui.solCount.textContent = text;
    ui.solCount.className = "chip solcount " + cls;
}
function countSolutions() {
    const k = game.pieces.map((p) => (p.onBoard && p.state === "ok" ? p.formIndex + ":" + p.worldCells().join(";") : "-")).join("|");
    if (!settings.solCount) {
        ui.solCount.classList.add("hidden");
        countKey = "";
        return;
    }
    ui.solCount.classList.remove("hidden");
    if (k === countKey)
        return;
    countKey = k;
    clearTimeout(countTimer);
    if (counter) {
        counter.terminate();
        counter = null;
    }
    if (game.solved) {
        ui.solCount.classList.add("hidden");
        return;
    }
    // from the database (default): its solutions that hold the pieces placed; on the device only if asked
    if (!settings.solLocal && goal && goal.ids) {
        countFromDb();
        return;
    }
    countLocal();
}
/**
 * Counts on the device every solution that keeps the pieces placed right. note: added to the text,
 * e.g. when the database has none of them (it holds only part of the solutions).
 */
function countLocal(note = "") {
    showCount("Soluzioni possibili: conto…", "solcount--busy");
    const id = ++countId;
    countTimer = setTimeout(() => {
        if (id !== countId)
            return;
        const { rows, ncol } = coverProblem(game);
        const done = (count, complete) => {
            if (id !== countId)
                return;
            if (!complete)
                showCount(`Soluzioni possibili: più di ${fmt(count)}${note}`);
            else if (count === 0)
                showCount("Nessuna soluzione: togli un pezzo", "solcount--none");
            else
                showCount(`Soluzioni possibili: ${fmt(count)}${note}`, count === 1 ? "solcount--one" : "");
        };
        try {
            counter = new Worker(new URL("./count-worker.js?v=2c80a50e1f", import.meta.url), { type: "module" });
            counter.onmessage = (e) => {
                const m = e.data;
                if (m.id !== countId)
                    return;
                if (m.done) {
                    done(m.count, m.complete);
                    counter?.terminate();
                    counter = null;
                }
                else
                    showCount(`Soluzioni possibili: almeno ${fmt(m.count)}…`, "solcount--busy");
            };
            counter.onerror = () => { counter = null; showCount("Soluzioni possibili: -"); };
            counter.postMessage({ id, rows, ncol, maxNodes: COUNT_STEPS });
        }
        catch {
            // no module workers: count a little on the page instead
            const r = countCovers(rows, ncol, { maxNodes: 200000 });
            done(r.count, r.complete);
        }
    }, 250);
}
// The database's count for the pieces placed right (Unity: RequestTargetSolutionPreviewGhost): one
// query a board, kept; a server not answering is asked again only after a while.
let dbDownUntil = 0;
function countFromDb() {
    const sql = countSql(goal.name, placedHashes(game));
    const id = ++countId;
    const show = (n) => {
        if (id !== countId)
            return;
        // the database holds only part of the solutions: none there does not mean none at all
        if (n === 0)
            countLocal(" (nessuna nel database)");
        else
            showCount(`Soluzioni nel database: ${fmt(n)}`, n === 1 ? "solcount--one" : "");
    };
    const down = () => { if (id === countId)
        showCount("Soluzioni nel database: non raggiungibile", "solcount--busy"); };
    if (dbCounts.has(sql)) {
        show(dbCounts.get(sql));
        return;
    }
    if (Date.now() < dbDownUntil) {
        down();
        countKey = "";
        return;
    }
    showCount("Soluzioni nel database: chiedo…", "solcount--busy");
    countTimer = setTimeout(async () => {
        if (id !== countId)
            return;
        try {
            const n = firstNumber(await dbQuery(sql));
            if (!(n >= 0))
                throw new Error("no count");
            dbCounts.set(sql, n);
            show(n);
        }
        catch {
            dbDownUntil = Date.now() + 30000;
            if (id === countId)
                countKey = ""; // asked again at the next move, once the wait is over
            down();
        }
    }, 300);
}
/** Tap = pointer down and up without moving (so scrolling the tray does not select). */
function onTap(el, fn) {
    let sx = 0, sy = 0, down = false;
    el.addEventListener("pointerdown", (e) => { down = true; sx = e.clientX; sy = e.clientY; });
    el.addEventListener("pointerup", (e) => {
        if (down && Math.hypot(e.clientX - sx, e.clientY - sy) < 12)
            fn();
        down = false;
    });
    el.addEventListener("pointercancel", () => (down = false));
}
const STATE_TEXT = { ok: ["al suo posto", "chip--good"], outside: ["fuori", "chip--bad"], overlap: ["sovrapposto", "chip--bad"], tray: ["nel vassoio", ""] };
let solvedClosed = false; // the «Risolto!» box closed by hand, the figure kept
let wasSolved = false; // solved at the last refresh: the party starts when the figure is just finished
function refresh() {
    if (game.solved && selected) {
        selected = null;
        setJollyPanel(false);
    }
    const placed = game.placedCount, total = game.pieces.length;
    ui.progress.textContent = `${placed} / ${total} · ${game.filledCells}/${game.cellCount}`;
    for (const c of trayCards) {
        const p = c.piece, s = p.state;
        c.el.classList.toggle("card--placed", s === "ok");
        c.el.classList.toggle("card--bad", s === "outside" || s === "overlap");
        c.el.classList.toggle("card--selected", p === selected);
        c.badge.textContent = isLocked(p) ? "🔒" : s === "ok" ? "✓" : s === "outside" || s === "overlap" ? "!" : "";
        if (p.forms)
            find(c.el, ".card__label").textContent = "JOLLY " + p.forms[p.formIndex].name;
    }
    for (const c of formCards) {
        c.el.classList.toggle("card--selected", !!game.jolly && game.jolly.formIndex === c.index);
        c.el.classList.toggle("card--off", !!game.jolly && !game.jolly.formIndices().includes(c.index));
    }
    ui.controls.classList.toggle("hidden", !selected);
    if (selected) {
        ui.pieceName.textContent = selected.forms ? "Jolly · " + selected.forms[selected.formIndex].name : "Pezzo " + selected.pretty;
        const under = overlapped(selected);
        const [t, cls] = under.length ? ["sopra " + under.map((q) => (q.isJolly ? "Jolly" : q.pretty)).join(", "), "chip--bad"] : STATE_TEXT[selected.state];
        ui.pieceStatus.textContent = t;
        ui.pieceStatus.className = "chip " + cls;
        ui.jollyForms.classList.toggle("hidden", !selected.isJolly);
    }
    if (game.solved && !wasSolved && partyReady)
        startParty();
    if (!game.solved && wasSolved)
        stopParty();
    wasSolved = game.solved;
    if (!game.solved)
        solvedClosed = false;
    if (game.solved)
        againUi();
    ui.solved.classList.toggle("hidden", !game.solved || solvedClosed);
    countSolutions();
}
game.onChange(refresh);
// ------------------------------------------------------------------ empty places no one can see
// Empty cells of the figure walled in on every side by the pieces placed: shown in light blue through
// the pieces (red would vanish on red wood), with a warning, since there is no way to look at them.
const holeMat = new THREE.MeshBasicMaterial({ color: 0x2ec4ff, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false });
const holeMesh = new THREE.Mesh(undefined, holeMat);
holeMesh.renderOrder = 10;
const holeEdges = new THREE.LineSegments(undefined, new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
holeEdges.renderOrder = 11;
holeMesh.add(holeEdges);
holeMesh.visible = false;
holeMesh.position.copy(cellToWorld([0, 0, 0]));
scene.add(holeMesh);
let holeKey = "";
function showHoles() {
    const cells = game.solved ? [] : hiddenEmpty(game);
    const k = cells.map(String).join("|");
    if (k === holeKey)
        return;
    holeKey = k;
    holeMesh.geometry?.dispose();
    holeMesh.visible = cells.length > 0;
    holeEdges.geometry?.dispose();
    if (cells.length) {
        holeMesh.geometry = pieceGeometry(cells, [0, 0, 0], S * 0.12);
        holeEdges.geometry = pieceEdges(cells, [0, 0, 0], S, S * 0.12);
    }
    const n = cells.length;
    ui.holes.textContent = n === 1 ? "⚠ 1 posto vuoto nascosto dentro la figura" : `⚠ ${n} posti vuoti nascosti dentro la figura`;
    ui.holes.classList.toggle("hidden", !n);
    ui.holes.dataset.cells = k;
}
game.onChange(showHoles);
// ------------------------------------------------------------------ pieces on top of each other
// The cells two pieces share, as red cubes seen through the wood (setting showOverlap).
const overlapMat = new THREE.MeshBasicMaterial({ color: 0xff1a1a, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false });
const overlapMesh = new THREE.Mesh(new THREE.BufferGeometry(), overlapMat);
// white bars round them: on a red piece the red alone would not show
const overlapEdges = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true }));
overlapMesh.renderOrder = 6;
overlapEdges.renderOrder = 7;
const overlapGroup = new THREE.Group();
overlapGroup.position.copy(cellToWorld([0, 0, 0]));
overlapGroup.add(overlapMesh, overlapEdges);
overlapGroup.visible = false;
scene.add(overlapGroup);
let overlapKey = "";
function showOverlap() {
    const cells = settings.showOverlap ? game.sharedCells().map((s) => s.cell) : [];
    overlapGroup.visible = cells.length > 0;
    const k = cells.map(String).sort().join("|");
    if (!cells.length || k === overlapKey)
        return;
    overlapKey = k;
    overlapMesh.geometry.dispose();
    overlapEdges.geometry.dispose();
    overlapMesh.geometry = pieceGeometry(cells, [0, 0, 0], S);
    const lines = pieceEdges(cells, [0, 0, 0], S);
    overlapEdges.geometry = edgeBars(lines, S * 0.06);
    lines.dispose();
}
game.onChange(showOverlap);
// ------------------------------------------------------------------ screen options (Settings «Schermo»)
// Zoom buttons: shown, hidden, or «Intelligente» (hidden once the wheel or two fingers have zoomed,
// remembered); the «0 / 13» chip can go; the empty cells of the figure are drawn as only
// the outline, as before (outline, see-through figure, floor grid) or as every cube still missing.
let zoomUsed = store.get("kuedro.zoomUsed") === "1";
/** The wheel or a pinch zoomed: with «Intelligente» the buttons are not needed any more. */
function zoomGestureUsed() {
    if (zoomUsed)
        return;
    zoomUsed = true;
    store.set("kuedro.zoomUsed", "1");
    applyScreen();
}
const emptyCubes = new THREE.LineSegments(undefined, new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.45 }));
emptyCubes.position.copy(cellToWorld([0, 0, 0]));
emptyCubes.visible = false;
scene.add(emptyCubes);
let emptyKey = null;
/** The edges of every empty cell of the figure, a little inside it (only with «Tutti i cubi»). */
function showEmptyCubes() {
    const on = settings.emptyCells === "cubes";
    emptyCubes.visible = on;
    if (!on) {
        emptyKey = null;
        return;
    }
    const filled = new Set();
    for (const p of game.pieces)
        if (p.onBoard)
            for (const c of p.worldCells())
                filled.add(String(c));
    const cells = game.targetCells.filter((c) => !filled.has(String(c)));
    const k = cells.map(String).join("|");
    if (k === emptyKey)
        return;
    emptyKey = k;
    const h = S * 0.46, pos = [];
    for (const c of cells) {
        const o = [c[0] * S, c[1] * S, c[2] * S];
        // the 12 edges: along each axis, at the 4 corners of the other two
        for (let ax = 0; ax < 3; ax++)
            for (const a of [-h, h])
                for (const b of [-h, h]) {
                    const p0 = [0, 0, 0], p1 = [0, 0, 0];
                    p0[ax] = -h;
                    p1[ax] = h;
                    p0[(ax + 1) % 3] = p1[(ax + 1) % 3] = a;
                    p0[(ax + 2) % 3] = p1[(ax + 2) % 3] = b;
                    pos.push(o[0] + p0[0], o[1] + p0[1], o[2] + p0[2], o[0] + p1[0], o[1] + p1[1], o[2] + p1[2]);
                }
    }
    emptyCubes.geometry?.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    emptyCubes.geometry = g;
}
game.onChange(showEmptyCubes);
function applyScreen() {
    const hideZoom = settings.zoomBtns === "hide" || (settings.zoomBtns === "auto" && zoomUsed);
    document.body.classList.toggle("nozoom", hideZoom);
    document.body.classList.toggle("noprogress", !settings.progress);
    for (const n of ["targetGhost", "floorGrid"]) {
        const o = scene.getObjectByName(n);
        if (o)
            o.visible = settings.emptyCells !== "outline";
    }
    showEmptyCubes();
}
// ------------------------------------------------------------------ moves (screen relative)
const tmpV = new THREE.Vector3();
function camAxes() {
    const r = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const f = camera.getWorldDirection(new THREE.Vector3());
    return { r, u, f };
}
const dominant = (v, exclude) => {
    let best = -1, bv = -1;
    for (let i = 0; i < 3; i++) {
        if (i === exclude)
            continue;
        const a = Math.abs(v.getComponent(i));
        if (a > bv) {
            bv = a;
            best = i;
        }
    }
    return best;
};
const unit = (i, v) => { const o = [0, 0, 0]; o[i] = v.getComponent(i) >= 0 ? 1 : -1; return o; };
/** Grid axes closest to the screen's right, up and forward; never the same axis twice. */
function gridAxes() {
    const { r, u, f } = camAxes();
    const ri = dominant(r, -1);
    const ui2 = dominant(u, ri);
    const fi = 3 - ri - ui2;
    return { right: unit(ri, r), up: unit(ui2, u), fwd: unit(fi, f) };
}
const neg = (a) => a.map((v) => -v);
function doMove(kind) {
    if (!selected)
        return;
    const a = gridAxes();
    const map = { left: neg(a.right), right: a.right, up: a.up, down: neg(a.up), away: a.fwd, near: neg(a.fwd) };
    moveOne(selected, map[kind]);
}
function doRotate(kind) {
    if (!selected)
        return;
    const a = gridAxes();
    // Right-handed: +90 around an axis is counter-clockwise seen from its tip.
    const map = {
        spinL: neg(a.fwd), spinR: a.fwd, // around the view direction
        tiltUp: neg(a.right), tiltDown: a.right, // the face toward you goes up / down
        turnL: neg(a.up), turnR: a.up, // the face toward you goes left / right
    };
    turnPiece(selected, map[kind], turnsOf(selected)(map[kind]));
}
/**
 * How many quarter turns a turn of the piece makes around each axis (0: of no use). Always 1, unless
 * «Salta le rotazioni inutili» is on: then the orientations the puzzle has no use for are skipped.
 */
function turnsOf(piece) {
    return settings.skipTurns ? usefulTurns(game, piece) : () => 1;
}
/** Turns the piece, or says why it does not. */
function turnPiece(piece, axis, quarters) {
    if (quarters) {
        viewOf(piece).swing(axis, (quarters * Math.PI) / 2);
        game.rotate(piece, axis, quarters);
    }
    else
        toast(`${pieceLabel(piece)}: girato così resta uguale o non entra nella figura.`);
}
/** Press-and-hold repeat for move keys. */
function holdRepeat(el, fn) {
    let t1, t2;
    const stop = () => { clearTimeout(t1); clearInterval(t2); el.classList.remove("pressed"); };
    el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        el.classList.add("pressed");
        fn();
        t1 = setTimeout(() => (t2 = setInterval(fn, 170)), 380);
    });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"])
        el.addEventListener(ev, stop);
}
document.querySelectorAll("[data-move]").forEach((b) => holdRepeat(b, () => doMove(b.dataset.move)));
document.querySelectorAll("[data-rot]").forEach((b) => b.addEventListener("click", () => doRotate(b.dataset.rot)));
$("toTray").addEventListener("click", () => { if (selected) {
    game.toTray(selected);
    select(null);
} });
$("done").addEventListener("click", () => select(null));
$("jollyForms").addEventListener("click", () => setJollyPanel(ui.jollyPanel.classList.contains("hidden")));
$("jollyClose").addEventListener("click", () => setJollyPanel(false));
// closed, the finished figure stays on the board to be looked at; it shows again when solved anew
// (and the party ends: the figure stands still, in its own colours, to be looked at)
$("solvedClose").addEventListener("click", () => { solvedClosed = true; ui.solved.classList.add("hidden"); stopParty(); });
holdRepeat($("zoomIn"), () => (orbit.zoom *= 0.92));
holdRepeat($("zoomOut"), () => (orbit.zoom *= 1.08));
$("viewReset").addEventListener("click", () => { orbit.theta = orbitHome.theta; orbit.phi = orbitHome.phi; orbit.zoom = 1; });
// ------------------------------------------------------------------ hints
// "Aiuto" shows where a piece can go (a see-through copy), without moving it: the player puts it there.
// Each tap shows the next place that still leads to a solution; the stored solution's place comes first.
// Level «Mista»: a piece laid out of the figure gets its place at once; with none, the first tap names a
// piece of the tray and the next one shows where it goes.
const HINT_STEPS = 400000; // search steps to prove one place leads to a solution
const hintMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false });
const hintEdgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
const hintGroup = new THREE.Group();
const hintMesh = new THREE.Mesh(undefined, hintMat), hintEdges = new THREE.LineSegments(undefined, hintEdgeMat);
// the see-through copy first writes its depth (a little behind), so the edges at its back stay hidden
const hintDepth = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
hintDepth.renderOrder = 1;
hintMesh.renderOrder = 2;
hintEdges.renderOrder = 3;
hintGroup.add(hintDepth, hintMesh, hintEdges);
hintGroup.visible = false;
scene.add(hintGroup);
// what the hint depends on: the other pieces well placed (the hinted piece itself may move freely)
const boardKey = (except) => game.pieces.filter((p) => p !== except && p.onBoard && p.state === "ok")
    .map((p) => p.name + ":" + p.worldCells().map((c) => c.join()).sort().join("|")).join(";");
/** The hint going on: its piece, the board it was made for, the places found, the one shown; named: only the piece told so far (level «Mista»). */
let hint = null;
let hintSeq = 0; // counts the hints shown (the browser test waits on it)
function clearHint() {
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
        hintWorker ||= new Worker(new URL("./count-worker.js?v=2c80a50e1f", import.meta.url), { type: "module" });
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
/**
 * After a piece is put down: a solution with every piece placed as now? The piece answers (reactions.ts,
 * setting `reactions`): happy if there is one, else an error, and it glows until the board changes.
 * Not known within the steps: nothing said. The print of the figure waits for it too (PieceView.showPrint).
 * quiet: only for the print, the piece was put down before.
 */
let deadWorker = null, deadSeq = 0;
function checkPutDown(p, quiet = false) {
    const key = boardKey(null), seq = ++deadSeq;
    unchecked.clear(); // the check is of the whole board
    if (game.solved) {
        refused.clear();
        return;
    }
    if (!quiet)
        unchecked.add(p);
    const { rows, ncol } = coverProblem(game);
    const done = (count, complete) => {
        if (seq !== deadSeq || boardKey(null) !== key || !p.onBoard)
            return;
        unchecked.clear();
        if (count === 0 && !complete)
            return;
        if (count > 0)
            refused.clear();
        else if (!quiet)
            refused.set(p, placeKey(p));
        if (quiet)
            return;
        if (settings.reactions)
            viewOf(p).react(count > 0 ? "good" : "bad");
        if (count === 0) {
            deadPiece = p;
            deadKey = key;
            toast(`${pieceLabel(p)}: messo così non c'è più nessuna soluzione.`, 4000);
        }
    };
    try {
        deadWorker?.terminate();
        deadWorker = new Worker(new URL("./count-worker.js?v=2c80a50e1f", import.meta.url), { type: "module" });
        deadWorker.onmessage = (e) => { if (e.data.done) {
            done(e.data.count, e.data.complete);
            deadWorker?.terminate();
            deadWorker = null;
        } };
        deadWorker.onerror = () => { deadWorker = null; if (seq === deadSeq)
            unchecked.clear(); };
        deadWorker.postMessage({ id: seq, rows, ncol, maxNodes: HINT_STEPS, limit: 1 });
    }
    catch {
        const r = countCovers(rows, ncol, { maxNodes: HINT_STEPS / 4, limit: 1 });
        done(r.count, r.complete);
    }
}
// a piece without its print because of the others: checked again when they have changed
let recheck = 0;
function checkAgain() {
    clearTimeout(recheck);
    if (!facePrint || !(refused.size || unchecked.size))
        return;
    recheck = window.setTimeout(() => {
        for (const p of refused.keys())
            if (!p.onBoard)
                refused.delete(p);
        const p = [...unchecked, ...refused.keys()].find((x) => x.onBoard);
        if (selected || deadWorker)
            checkAgain(); // later: a piece in hand, or a check going on
        else if (p)
            checkPutDown(p, true);
    }, 400);
}
game.onChange(checkAgain);
game.onChange(() => { if (deadPiece && boardKey(null) !== deadKey) {
    deadPiece = null;
    deadKey = "";
} });
/** The piece to help with: the selected one, else the next one of the stored solution, else the first left (level «Mista»: see mixedHintPiece). */
function hintPiece() {
    if (settings.hints === HINT.mixed)
        return mixedHintPiece(game, selected);
    // the piece selected is the one the hint is for, always; with none, the next of the solution
    if (selected)
        return selected;
    const steps = hintFromSolution(game);
    if (steps && steps.length)
        return steps[0].piece;
    return game.pieces.find((p) => !(p.onBoard && p.state === "ok")) || null;
}
const pieceLabel = (p) => (p.isJolly ? "Jolly" : "Pezzo " + p.pretty);
/** Level «Pezzo»: only which piece to try, not where. */
function namePiece(p, c, more = "") {
    hintSeq++;
    hintGroup.visible = false; // the shape of the hint before, if any
    const card = trayCards.find((t) => t.piece === p);
    if (p.onBoard) {
        if (selected !== p)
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
    if (settings.hints === HINT.mixed && selected && selected !== p)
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
    if (p.onBoard && selected !== p)
        select(p);
    history.begin(); // the form and the place given by the hint: one step to undo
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
        if (selected !== p)
            select(p);
        game.emit();
        history.end();
        toast(`${pieceLabel(p)}: messo al suo posto.`);
        return;
    }
    history.end();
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
        if (selected === p)
            setTimeout(() => { if (selected === p)
                select(null); }, 0);
        toast(`${pieceLabel(p)}: giusto!`);
    }
});
$("hint").addEventListener("click", () => nextHint());
// ------------------------------------------------------------------ undo
// «Annulla» and Ctrl+Z go back one move at a time to the start of the game (history.ts). A press of the
// pointer is one move, however many cells the piece goes: a drag, a button held down.
const history = new History(game);
const undoBtn = $("undo");
const undoUi = () => { undoBtn.disabled = !history.canUndo; };
game.onChange(() => { history.note(); undoUi(); });
/** A new game (or one found again): nothing before it to go back to. */
function forgetMoves() { history.reset(); undoUi(); }
window.addEventListener("pointerdown", (e) => { if (e.isPrimary)
    history.begin(); }, true);
/** After every other listener of the release: what they do (a piece dropped far out) is still the same move. */
const endPress = (e) => { if (e.isPrimary)
    setTimeout(() => { history.end(); undoUi(); }, 0); };
for (const ev of ["pointerup", "pointercancel"])
    window.addEventListener(ev, endPress);
function undo() {
    if (drag || menuOpen())
        return;
    const step = history.undo();
    if (!step) {
        toast("Niente da annullare.");
        return;
    }
    for (const i of applySnapshot(game, step.board))
        views[i].rebuild();
    clearHint();
    // the piece that went back stays in hand. Not through select(): it would lay down the one held now
    const p = step.changed.length === 1 ? game.pieces[step.changed[0]] : null;
    selected = p && p.onBoard && !isLocked(p) ? p : null;
    if (!selected?.isJolly)
        setJollyPanel(false);
    game.emit();
}
undoBtn.addEventListener("click", undo);
// ------------------------------------------------------------------ test hooks (tests/e2e.mjs)
// for the browser test: put the shown piece where the hint says
/** A piece by name (the tests name them). */
const pieceNamed = (name) => game.pieces.find((q) => q.name === name);
/** How well the figure drawn with photo i's camera covers its pieces' patch (-1: no camera or patch). */
function fitScore(i) {
    const v = photo.views[i], c = viewCamera(v), m = pieceMask(v.data, 160);
    return c && m ? overlap(m, cubeCorners.map((cs) => outline(cs.map(c.project)))) : -1;
}
const kuedroTest = {
    /** A new game on the same figure (what «Gioca ancora» / «Da vuoto» does). */
    restart: () => restart(),
    /** Puts a piece on the board in the figure (a piece from the tray goes round it): game.placeInFigure. */
    inFigure: (name) => { const p = pieceNamed(name); game.toTray(p); game.placeInFigure(p); },
    piece: (name) => { const p = pieceNamed(name); return { pos: p.pos.slice(), rot: p.rot, onBoard: p.onBoard, state: p.state }; },
    onBoard: () => game.pieces.filter((p) => p.onBoard).map((p) => p.name + ":" + p.pos + ":" + p.rot).join("|"),
    /** Where a piece's middle is on the screen (pixels). */
    screen: (name) => screenOf(pieceNamed(name)),
    /** The grid axes the view gives: right, up and away. */
    viewAxes: () => gridAxes(),
    controls: () => controlsMode,
    zone: (name, x, y) => grabZone(pieceNamed(name), x, y),
    /** The turns and moves offered for a piece grabbed at (x, y): their screen directions. */
    options: (name, x, y) => {
        const piece = pieceNamed(name);
        const dir = (o) => ({ axis: o.axis, x: o.v.x / len2(o.v), y: o.v.y / len2(o.v), len: o.len });
        return { moves: moveOptions(piece).map(dir), turns: turnOptions(piece, x, y).map(dir) };
    },
    guide: () => [...guideG.children].map((el) => el.getAttribute("class") ?? "").filter((c) => !c.startsWith("head")),
    /** What the zones layer shows: the zones (on) or not, the zone under the pointer, and the held point. */
    zones: () => {
        const dot = find(zones, ".grab-dot");
        return { on: zones.classList.contains("on"), active: zones.dataset.active || "", held: zones.classList.contains("on") && dot.style.display !== "none" ? { x: Number(dot.getAttribute("cx")), y: Number(dot.getAttribute("cy")) } : null };
    },
    /** Turns the view to one of a few set places (-1: back home). */
    view: (k) => {
        if (k < 0) {
            orbit.theta = orbitHome.theta;
            orbit.phi = orbitHome.phi;
            return;
        }
        orbit.theta = orbitHome.theta + k * 0.9;
        orbit.phi = 0.25 + (k % 3) * 0.45;
    },
    /** The piece under (x, y), by name. */
    at: (x, y) => { const h = hitPiece(x, y); return h ? pieceOfHit(h).name : null; },
    /** How the piece shows against how it is in the game: the angle (degrees) and the distance (cells) between. */
    lag: (name) => {
        const v = viewOf(pieceNamed(name));
        return { angle: THREE.MathUtils.radToDeg(v.group.quaternion.angleTo(rotQuat[v.piece.rot])), dist: v.group.position.distanceTo(cellToWorld(v.piece.pos)) / S };
    },
    /** The cells held by two pieces, and whether they are shown. */
    overlaps: () => ({ cells: game.sharedCells().length, shown: overlapGroup.visible }),
    /** The 24 rotation matrices, to tell how far a piece turned. */
    rotations: () => ROTATIONS,
    hint: () => hint && hintGroup.visible && {
        seq: hintSeq, piece: hint.piece.name, ...hint.cands[hint.at],
        there: hint.piece.onBoard && hint.piece.worldCells().map(String).sort().join("|") === hint.cands[hint.at].k,
    },
    /** The stored solution on the board but for these pieces (by name). */
    layStored: (except = []) => placeLayout(challengeFrom(game, game.goal.solution, 0).placed.filter((s) => !except.includes(s.piece.name))),
    /**
     * Everything at rest: the pieces on the board arrived where they go and the camera done easing to its
     * band. Screen positions read before that move on: a test aims only once this is true, whatever the
     * frame rate (frames are few on a busy machine, so a short wait proves nothing).
     */
    settled: () => restFrames >= 2,
    /** Puts a piece at a cell and turn, as a move would (it stays selected if it was). */
    put: (name, pos, rot) => { const p = pieceNamed(name); p.pos = pos.slice(); p.rot = rot; p.onBoard = true; game.emit(); },
    dead: () => (deadPiece ? deadPiece.name : null),
    /** The piece's answer going on, and how far it is drawn from its place (cells). */
    reaction: (name) => {
        const v = viewOf(pieceNamed(name)), middle = v.thumbMesh.position.clone().negate();
        return v.reaction && { kind: v.reaction.kind, mark: v.reaction.mark.textContent, moved: v.body.localToWorld(middle.clone()).distanceTo(v.group.localToWorld(middle)) / S };
    },
    gapOf: (name) => viewOf(pieceNamed(name)).gap / S,
    bevelOf: (name) => viewOf(pieceNamed(name)).material.userData.bevel.value,
    /** What the board shows of the figure: the see-through figure, the floor grid, the empty cubes drawn. */
    board: () => ({ ghost: !!scene.getObjectByName("targetGhost")?.visible, grid: !!scene.getObjectByName("floorGrid")?.visible,
        cubes: emptyCubes.visible && emptyCubes.geometry ? emptyCubes.geometry.attributes.position.count / 24 : 0 }),
    profile: () => (profile ? { name: profile.name, panel: profile.panel, reduced, admin: ADMIN } : { reduced, admin: ADMIN }),
    roundOf: (name) => viewOf(pieceNamed(name)).material.userData.round.value,
    /** The camera's state, to tell what went wrong when a test fails. */
    cam: () => ({ shift: orbit.shift, shiftX: orbit.shiftX, dist: orbit.dist, phi: orbit.phi, theta: orbit.theta, zoom: orbit.zoom, fa: freeArea(), w: window.innerWidth, h: window.innerHeight }),
    /** The pieces laid when this game started. */
    start: () => start.steps.map((s) => s.piece.name).sort(),
    holes: () => ui.holes.dataset.cells ? ui.holes.dataset.cells.split("|") : [],
    locked: () => [...lockedPieces].filter((p) => p.onBoard).map((p) => p.name).sort(),
    flying: () => views.filter((v) => v.piece.onBoard && v.flying).length,
    /** The pieces on their way back to the tray. */
    returning: () => views.filter((v) => !v.piece.onBoard && v.flying).map((v) => v.piece.name),
    /** One step of a piece's flight from (or to) its card: how far, in px, it is drawn from the middle of the card's picture. */
    offCard: (name) => {
        const v = viewOf(pieceNamed(name)), r = trayCards[v.piece.index].el.getBoundingClientRect();
        const c = toScreen(v.group.localToWorld(v.thumbMesh.position.clone().negate()));
        return { visible: v.group.visible, inTray: v.inTray, scale: v.group.scale.x, px: Math.hypot(c.x - (r.left + r.width / 2), c.y - (r.top + (r.height - THUMB_LABEL) / 2)) };
    },
    geometryGap: (name) => { const v = viewOf(pieceNamed(name)); v.mesh.geometry.computeBoundingBox(); return v.mesh.geometry.boundingBox.getSize(new THREE.Vector3()).toArray(); },
    /** The shadow floor must not hide what goes below it: no depth written, drawn before the pieces. */
    floorDepth: () => { const f = scene.getObjectByName("shadowFloor"); return { depthWrite: f.material.depthWrite, renderOrder: f.renderOrder }; },
    settings: () => ({ ...settings, shadowMap: renderer.shadowMap.enabled, floor: !!scene.getObjectByName("shadowFloor")?.visible,
        clear: "#" + renderer.getClearColor(new THREE.Color()).getHexString() }),
    /** The pieces on the board with a part of the figure's print, by name. */
    printed: () => views.filter((v) => v.prints.length).map((v) => (v.piece.isJolly ? "J" : v.piece.name)),
    /** Whether a piece's print is appearing, shining. */
    shining: (name) => !!viewOf(pieceNamed(name)).shine,
    /** Whether the square piece shows its own logo. */
    logoShown: () => views.some((v) => v.logos.some((d) => d.visible)),
    /** The colour of the Kuedro logo on the square piece. */
    logoColor: () => "#" + logoMaterial().color.getHexString(),
    /** The lamps now: the board's key light, the cards' one (intensity and colour). */
    lamps: () => [key ?? spot, thumbKey].map((l) => ({ intensity: l.intensity, color: "#" + l.color.getHexString() })),
    hintCount: () => hintSeq,
    /** The scene drawn now as a picture, and where the figure's base corners are on it (a photo at an angle). */
    snapshot: () => {
        // the scene at rest: pieces still flying in and the camera still easing would make the picture depend on
        // the frame rate (a slow machine draws fewer frames in the same time)
        updateCamera(10);
        for (const v of views)
            v.update(10, v.piece === selected, false); // not solved: its pulse of light would change the picture
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
        renderer.clear();
        renderer.render(scene, camera);
        const url = canvas.toDataURL("image/png");
        const kx = canvas.width / window.innerWidth;
        const corners = BASE.map(([X, Z]) => { const s = toScreen(cellToWorld([BX - 0.5 + X, BY - 0.5, BZ - 0.5 + Z])); return [s.x * kx, s.y * kx]; });
        return { url, corners };
    },
    preview: () => ({ open: previewOpen(), busy: preview.busy, index: preview.index, total: preview.total, source: preview.source, placed: challenge.placed,
        jollyForm: preview.jollyForm, laid: [...laidSet()].map((i) => game.pieces[i].name).sort(), solution: preview.sol, error: preview.error }),
    challenge: () => ({ on: challenge.on, busy: challenge.busy, where: challenge.where, index: challenge.last, missing: challenge.missing, jollyForm: challenge.jollyForm ?? null,
        allowed: game.jolly && game.jolly.allowed ? [...game.jolly.allowed] : null, solution: game.goal && game.goal.solution }),
    photo: {
        load: (url) => loadPhoto(url),
        addView: (url) => addView(url),
        allCells: () => game.targetCells.map((c) => c.join()),
        fitScore,
        trueScore: (i, corners) => {
            const v = photo.views[i], keep = [v.corners, v.turn];
            v.corners = corners;
            v.turn = 0;
            const sc = fitScore(i);
            v.corners = keep[0];
            v.turn = keep[1];
            return sc;
        },
        viewInfo: (i) => ({ corners: photo.views[i].corners, turn: photo.views[i].turn }),
        layerInfo: () => ({ corners: lay().corners, turn: lay().turn }),
        viewCorners: (i, c) => { photo.views[i].corners = c; photo.views[i].turn = 0; rebuildFromViews(); },
        corners: (c) => { lay().corners = c; lay().turn = 0; detectPhoto(); },
        layer: (i) => { photo.at = i; if (!lay().img)
            blankLayer(lay()); drawLayers(); drawPhoto(); return layers.length; },
        filled: () => [...photo.filled].sort(),
        // where on the page the dot of a cube is, in the photo shown (only if a tap there hits that cube)
        dotOf: (k) => {
            const v = view(), cam = v && viewCamera(v), c = cubes.find((t) => t.key === k);
            const q = cam && c && cam.project([c.at[0] + 0.5, c.at[1] + 0.5, c.at[2] + 0.5]);
            if (!q || !v || cubeAt(v, q[0], q[1]) !== k)
                return null;
            const r = pc.getBoundingClientRect();
            return { x: r.left + q[0] * photo.scale * (r.width / pc.width), y: r.top + q[1] * photo.scale * (r.height / pc.height) };
        },
        setFilled: (keys, maybe = []) => { photo.filled = new Set(keys); photo.maybe = new Set(maybe); photoChanged(); drawLayers(); drawPhoto(); },
        maybe: () => [...photo.maybe].sort(),
        check: () => checkPhoto(),
        verdict: () => photo.verdict,
        layouts: () => photo.layouts.length,
        placed: () => game.pieces.filter((p) => p.onBoard).flatMap((p) => p.worldCells().map((c) => c.join())).sort(),
    },
    outBy: (name) => { const p = pieceNamed(name); return p && p.onBoard ? outBy(p) : null; },
    placeHint: () => {
        if (!hint || !hintGroup.visible)
            return false;
        const p = hint.piece, c = hint.cands[hint.at];
        p.pos = c.pos.slice();
        p.rot = c.rot;
        p.onBoard = true;
        game.emit();
        return true;
    },
};
window.kuedroTest = kuedroTest;
// ------------------------------------------------------------------ keyboard and menus
// a menu open (figures or settings): the input is for the menu, not the game
const menuOpen = () => ["goalPanel", "settingsPanel", "photoPanel", "previewPanel"].some((id) => !$(id).classList.contains("hidden"));
function closeMenus() { setSettingsPanel(false); setGoalPanel(false); setPhotoPanel(false); if (previewOpen())
    setPreview(false); }
// keyboard (desktop)
window.addEventListener("keydown", (e) => {
    const k = e.key;
    if (menuOpen()) {
        if (k === "Escape")
            closeMenus();
        return;
    }
    // typing in a field or moving a slider: not a game key
    const typing = e.target instanceof Element && e.target.closest("input, select, textarea");
    // with Ctrl (Cmd) only undo is the game's: the other shortcuts are the browser's
    if (e.ctrlKey || e.metaKey) {
        if (k.toLowerCase() === "z" && !e.shiftKey && !e.altKey && !typing) {
            undo();
            e.preventDefault();
        }
        return;
    }
    if (typing || (e.target instanceof Element && e.target.closest(".panel")))
        return;
    const mv = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", PageUp: "away", PageDown: "near" }[k];
    const rt = { q: "spinL", e: "spinR", r: "tiltUp", f: "tiltDown", a: "turnL", d: "turnR" }[k.toLowerCase()];
    if (mv) {
        doMove(mv);
        e.preventDefault();
    }
    else if (rt)
        doRotate(rt);
    else if (k === "Escape")
        select(null);
    else if (k === "Backspace" && selected) {
        game.toTray(selected);
        select(null);
        e.preventDefault();
    }
    else if (k.toLowerCase() === "h")
        $("hint").click();
});
// ------------------------------------------------------------------ canvas gestures
const pointers = new Map();
let gesture = null;
const raycaster = new THREE.Raycaster();
canvas.addEventListener("pointerdown", (e) => {
    // with a menu open a touch on the scene only closes the menu
    if (menuOpen()) {
        closeMenus();
        e.preventDefault();
        return;
    }
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size > 1)
        endDrag();
    if (pointers.size === 1 && gestures() && startGesture(e)) {
        gesture = null;
        return;
    }
    if (pointers.size === 1)
        gesture = { type: "tap", sx: e.clientX, sy: e.clientY, t: performance.now() };
    else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        gesture = { type: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), acc: 0 };
    }
});
canvas.addEventListener("pointermove", (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev)
        return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (!gesture || drag)
        return;
    if (gesture.type === "pinch" && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (gesture.d > 0 && d > 0)
            orbit.zoom *= gesture.d / d;
        gesture.d = d;
        gesture.d0 ??= d;
        if (Math.abs(d - gesture.d0) > 40)
            zoomGestureUsed(); // a real pinch, not two fingers twisting
        // "Gesti": two fingers twisting turn the selected piece around the view axis
        if (gestures() && selected && selected.onBoard)
            turnBy(gesture, selected, Math.atan2(b.y - a.y, b.x - a.x));
        return;
    }
    if (gesture.type === "tap" && Math.hypot(cur.x - gesture.sx, cur.y - gesture.sy) > 10)
        gesture.type = "orbit";
    if (gesture.type === "orbit") {
        const k = ((Math.PI * 1.1) / Math.max(320, window.innerHeight)) * settings.viewSpeed;
        orbit.theta -= (cur.x - prev.x) * k;
        orbit.phi += (cur.y - prev.y) * k;
    }
});
const endPointer = (e) => {
    if (!pointers.has(e.pointerId))
        return;
    pointers.delete(e.pointerId);
    if (gesture?.type === "pinch")
        endSpin(gesture);
    if (gesture && gesture.type === "tap" && pointers.size === 0 && performance.now() - gesture.t < 600)
        pick(e.clientX, e.clientY);
    if (pointers.size === 0)
        gesture = null;
    else if (gesture && gesture.type === "pinch")
        gesture = { type: "orbit-wait" };
};
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (menuOpen())
    return; orbit.zoom *= Math.exp(e.deltaY * 0.0012); zoomGestureUsed(); }, { passive: false });
/** The piece a ray hit (each mesh knows its view). */
const pieceOfHit = (h) => h.object.userData.view.piece;
function hitPiece(x, y) {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    // the pieces laid by the challenge cannot be taken: a touch on them turns the view
    const meshes = views.filter((v) => v.piece.onBoard && !isLocked(v.piece)).map((v) => v.mesh);
    return raycaster.intersectObjects(meshes, false)[0] || null;
}
function pick(x, y) {
    const hit = hitPiece(x, y);
    if (hit)
        select(pieceOfHit(hit));
    else
        letGo();
}
/** A click off the pieces lets the selected one go, as «Fatto» does (setting clickOut). */
function letGo() {
    if (!selected || !settings.clickOut)
        return;
    hoverPiece = null; // the pointer may still be in its circle: no zones round the piece just left
    hoverZone = "";
    select(null);
}
// ------------------------------------------------------------------ mouse gestures ("Gesti")
// A piece taken near its middle moves, taken by its edge it turns (one turn per drag); it follows the
// pointer all along, and settles in the nearest cell or orientation when let go.
// Both offer only gestures that look different from this view: for each of the 3 grid axes the screen
// direction it gives is worked out (a cell's step for a move, the path of the grabbed point for a
// quarter turn, on a ball of a set size round the piece). One that barely shows, or that runs too close to another, is left out: of two alike
// the one that shows best (the longer on the screen) stays. The drag goes with the closest one left;
// while dragging, the ones left are drawn as arrows (the turns as the arcs the grabbed point would follow).
// Shift + drag: only away / near. Right button drawn in a circle: turns around the view axis (two fingers
// twisting on a touch screen). Double click: a quarter turn. A card dragged up out of the tray puts its
// piece under the pointer; a piece pushed right out of the box goes back to the tray.
const TURN_AT = Math.PI / 3; // a circle this far round gives a quarter turn
const MIN_SHARE = 0.35; // a gesture shorter than this share of the longest one is left out
const MIN_APART = Math.cos(THREE.MathUtils.degToRad(25)); // two gestures closer than 25 degrees: keep one
const AXES3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
let drag = null;
const len2 = (v) => Math.hypot(v.x, v.y);
const toScreen = (w) => { const q = w.clone().project(camera); return { x: ((q.x + 1) / 2) * window.innerWidth, y: ((1 - q.y) / 2) * window.innerHeight }; };
/** Screen pixels of one cell along a grid axis, from where the piece is. */
function screenStep(piece, axis) {
    const a = toScreen(cellToWorld(piece.pos)), b = toScreen(cellToWorld(piece.pos.map((v, i) => v + axis[i])));
    return { x: b.x - a.x, y: b.y - a.y };
}
/** Keeps the options that look different: longest first, none too short, none too close to one kept. */
function distinct(options) {
    options.sort((p, q) => q.len - p.len);
    const kept = [];
    for (const o of options) {
        if (!options.length || o.len < MIN_SHARE * options[0].len || o.len < 4)
            continue;
        if (kept.some((k) => Math.abs((k.v.x * o.v.x + k.v.y * o.v.y) / (len2(k.v) * len2(o.v))) > MIN_APART))
            continue;
        kept.push(o);
    }
    return kept;
}
/** The moves this view offers: grid axes with their screen step, distinct from each other. */
function moveOptions(piece) {
    return distinct(AXES3.map((a) => { const v = screenStep(piece, a); return { axis: a, v, len: len2(v) }; }));
}
/** The middle of a piece in the world. */
function centreOf(piece) {
    const v = viewOf(piece);
    v.mesh.geometry.computeBoundingBox();
    return v.mesh.localToWorld(v.mesh.geometry.boundingBox.getCenter(new THREE.Vector3()));
}
/**
 * The turns this view offers to a piece grabbed at (x, y): per axis, the arcs the point would follow.
 * The point is taken on a ball round the piece, a little larger than its circle, and not on the piece
 * itself: so the arcs are as long, and as easy to tell apart, for any piece, zoom and grabbed point.
 * all: the turns of no use too, to say why they are not on offer.
 */
function turnOptions(piece, x, y, all = false) {
    const c = centreOf(piece), at = toScreen(c), { r: right, u: up, f } = camAxes();
    const edge = toScreen(c.clone().add(right));
    const px = Math.hypot(edge.x - at.x, edge.y - at.y); // pixels of one world unit, where the piece is
    const R = zoneRadius(), ball = BALL * R;
    const dist = Math.hypot(x - at.x, y - at.y), k = dist > R ? R / dist : 1; // off the circle: from its rim
    const dx = (x - at.x) * k, dy = (y - at.y) * k;
    const grab = right.multiplyScalar(dx / px).addScaledVector(up, -dy / px).addScaledVector(f, -Math.sqrt(ball * ball - dx * dx - dy * dy) / px);
    const start = toScreen(grab.clone().add(c));
    const turns = turnsOf(piece);
    const opts = [];
    for (const axis of AXES3) {
        const A = new THREE.Vector3(axis[0], axis[1], axis[2]);
        // drawn from the pointer
        const arc = (sign) => Array.from({ length: 13 }, (_, i) => {
            const q = toScreen(grab.clone().applyAxisAngle(A, (sign * i * Math.PI) / 24).add(c));
            return { x: q.x + x - start.x, y: q.y + y - start.y };
        });
        const arcs = [1, -1].map((sign) => ({ sign, quarters: turns(axis.map((v) => v * sign)), pts: arc(sign) }));
        const plus = arcs[0].pts;
        let len = 0;
        for (let i = 1; i < plus.length; i++)
            len += Math.hypot(plus[i].x - plus[i - 1].x, plus[i].y - plus[i - 1].y);
        // the way the point starts off: what the drag is compared with
        const v = { x: plus[2].x - plus[0].x, y: plus[2].y - plus[0].y };
        const useful = all ? arcs : arcs.filter((t) => t.quarters > 0);
        if (useful.length && len2(v) > 1e-6)
            opts.push({ axis, v, len, arcs: useful });
    }
    return distinct(opts);
}
/** The option and sign whose direction is closest to the drag, if close enough (within 60 degrees). */
function closest(options, dx, dy) {
    const l = Math.hypot(dx, dy);
    let best = null;
    for (const o of options)
        for (const sign of o.arcs ? o.arcs.map((t) => t.sign) : [1, -1]) {
            const cos = (sign * (o.v.x * dx + o.v.y * dy)) / (len2(o.v) * l || 1);
            if (cos > 0.5 && (!best || cos > best.cos))
                best = { o, sign, cos };
        }
    return best;
}
// ---- the arrows: an SVG over the page
const SVGNS = "http://www.w3.org/2000/svg";
const guide = document.createElementNS(SVGNS, "svg");
guide.id = "gestureGuide";
guide.innerHTML = "<g></g>";
document.body.appendChild(guide);
const guideG = find(guide, "g");
function drawGuide(paths) {
    guideG.innerHTML = "";
    if (!settings.arrows)
        paths = [];
    for (const { pts, cls } of paths) {
        const el = document.createElementNS(SVGNS, "path");
        el.setAttribute("d", "M" + pts.map((q) => q.x.toFixed(1) + "," + q.y.toFixed(1)).join(" L"));
        el.setAttribute("class", cls);
        guideG.appendChild(el);
        // the arrow's head, a small triangle at the end, pointing the way the path goes
        const e = pts[pts.length - 1], f = pts[Math.max(0, pts.length - 3)];
        const l = Math.hypot(e.x - f.x, e.y - f.y) || 1, ux = (e.x - f.x) / l, uy = (e.y - f.y) / l, h = 13;
        const head = document.createElementNS(SVGNS, "path");
        head.setAttribute("d", `M${e.x + ux * 4},${e.y + uy * 4} L${e.x - ux * h - uy * h * 0.6},${e.y - uy * h + ux * h * 0.6} L${e.x - ux * h + uy * h * 0.6},${e.y - uy * h - ux * h * 0.6} Z`);
        head.setAttribute("class", "head " + cls);
        guideG.appendChild(head);
    }
    guide.classList.toggle("on", paths.length > 0);
}
function drawMoveGuide(piece, options, chosen = null) {
    const c = toScreen(centreOf(piece));
    const paths = [];
    const R = zoneRadius();
    for (const o of options)
        for (const sign of [1, -1]) {
            // always as long, up to the rim of the circle
            const k = (sign * R) / (len2(o.v) || 1);
            paths.push({ pts: [{ x: c.x + o.v.x * k * 0.2, y: c.y + o.v.y * k * 0.2 }, { x: c.x + o.v.x * k, y: c.y + o.v.y * k }],
                cls: "move" + (chosen && chosen.o.axis === o.axis && chosen.sign === sign ? " chosen" : "") });
        }
    drawGuide(paths);
}
function drawTurnGuide(options, chosen = null) {
    const paths = [];
    for (const o of options)
        for (const { sign, pts } of o.arcs ?? [])
            paths.push({ pts, cls: "turn" + (chosen && chosen.o.axis === o.axis && chosen.sign === sign ? " chosen" : "") });
    drawGuide(paths);
}
// ---- the zones: where a piece moves from (the middle) and turns from (the ring round it), and the
// point it is held by while dragging, joined to the pointer. With a piece selected they are only that
// one's (see activePiece)
let hoverPiece = null, hoverZone = "";
const zones = document.createElementNS(SVGNS, "svg");
zones.id = "gestureZones";
zones.innerHTML = `<path class="zone-turn"/><circle class="zone-move"/><text class="zone-label zl-move">sposta</text><text class="zone-label zl-turn">ruota</text><line class="grab-line"/><circle class="grab-dot" r="7"/>`;
document.body.appendChild(zones);
canvas.addEventListener("pointerleave", () => { if (!drag) {
    hoverPiece = null;
    hoverZone = "";
} });
const ring2 = (cx, cy, r) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
function drawZones() {
    const piece = drag ? drag.piece : hoverPiece;
    const show = settings.zones && gestures() && piece && piece.onBoard && (drag ? drag.kind !== "rot" : true);
    zones.classList.toggle("on", !!show);
    if (!show)
        return;
    const z = grabZone(piece, 0, 0), c = drag?.kind === "edge" ? drag.centre : z.c, rm = z.r * MIDDLE;
    const [turn, move, lm, lt, line, dot] = [...zones.children];
    const set = (el, attrs) => { for (const [k, v] of Object.entries(attrs))
        el.setAttribute(k, String(v)); };
    // the ring: outer circle with the middle cut out
    turn.setAttribute("d", ring2(c.x, c.y, z.r) + " " + ring2(c.x, c.y, rm));
    set(move, { cx: c.x, cy: c.y, r: rm });
    const active = drag ? (drag.kind === "edge" ? "edge" : "middle") : hoverZone;
    zones.dataset.active = active;
    set(lm, { x: c.x, y: c.y + 4 });
    set(lt, { x: c.x, y: c.y - (rm + z.r) / 2 + 4 });
    // the held point follows the piece; a line to the pointer shows how far it lags
    const held = drag?.grabLocal ? toScreen(viewOf(piece).mesh.localToWorld(drag.grabLocal.clone())) : null;
    dot.style.display = line.style.display = held ? "" : "none";
    if (held) {
        set(dot, { cx: held.x, cy: held.y });
        set(line, { x1: held.x, y1: held.y, x2: drag?.px ?? held.x, y2: drag?.py ?? held.y });
    }
}
// ---- moving
const insideBox = (piece) => piece.worldCells().some((c) => c.every((v, i) => v >= 0 && v < D[i]));
/** How many steps the piece is out of the box: 0 if any cell is in it, 1 right next to it, and so on. */
const outBy = (piece) => Math.min(...piece.worldCells().map((c) => Math.max(...c.map((v, i) => (v < 0 ? -v : v >= D[i] ? v - D[i] + 1 : 0)))));
const FAR_OUT = 4; // out of the box (1) and then 3 more steps away
/** Out of the box and then taken at least 3 steps further, or out of sight: back to the tray. */
function farOut(piece) {
    if (!piece.onBoard || insideBox(piece))
        return false;
    if (outBy(piece) >= FAR_OUT)
        return true;
    const c = toScreen(centreOf(piece));
    return c.x < 0 || c.y < 0 || c.x > window.innerWidth || c.y > window.innerHeight;
}
function backToTray(piece) {
    game.toTray(piece);
    if (selected === piece)
        select(null);
    toast(`${pieceLabel(piece)}: lontano dalla scatola, torna nel vassoio.`);
}
/** Buttons: one cell along an axis; a piece pushed out of the box altogether goes back to the tray. */
function moveOne(piece, axis) {
    if (!game.move(piece, axis))
        return false;
    if (settings.outToTray && farOut(piece)) {
        backToTray(piece);
        return false;
    }
    return true;
}
function beginMove(id, piece, x, y, depth) {
    const d = { id, piece, kind: "move", depth, ax: x, ay: y, lx: x, ly: y, lock: null };
    drag = d;
    drawMoveGuide(piece, dragMoves(d));
    document.body.classList.add("dragging");
    return d;
}
/** The moves on offer now (Shift: only away / near). */
function dragMoves(d) {
    if (!d.depth)
        return moveOptions(d.piece);
    const f = gridAxes().fwd, v = screenStep(d.piece, f), up = { x: 0, y: -Math.max(24, len2(screenStep(d.piece, gridAxes().right))) };
    // looking straight along the axis it barely moves on the screen: then up on the screen means away
    return [{ axis: f, v: len2(v) > 0.4 * len2(up) ? v : up, len: Math.max(len2(v), 0.4 * len2(up)) }];
}
/**
 * Follows the pointer cell by cell. The way the pointer heads since the last step picks the move (the
 * closest one on offer; a short wiggle keeps the move already taken), and how far it went along that
 * move's screen direction from where the piece stands says when to take the next cell.
 */
function dragTo(x, y) {
    for (let n = 0; n < 24 && drag && drag.kind === "move"; n++) {
        const d = drag;
        let opts = dragMoves(d);
        // one gesture per press: once a move is taken only its axis stays on offer, forward and back
        const lock = d.lock;
        if (lock) {
            const same = opts.find((o) => o.axis.join() === lock.axis.join());
            const v = same ? same.v : screenStep(d.piece, lock.axis);
            opts = [{ axis: lock.axis, v, len: Math.max(len2(v), 1) }];
        }
        const fx = x - d.lx, fy = y - d.ly;
        let best = null;
        if (lock) {
            // on the rail: which way is where the pointer is along it, forward or back
            const o = opts[0], along = o.v.x * (x - d.ax) + o.v.y * (y - d.ay);
            best = { o, sign: along >= 0 ? 1 : -1 };
        }
        else if (Math.hypot(fx, fy) >= 8)
            best = closest(opts, fx, fy);
        if (!best)
            break;
        const b = best;
        // the way of the move on the screen, and how far the pointer goes for one cell: never less than
        // STEP_MIN, or an axis seen almost end on would run many cells at a touch
        const l = len2(b.o.v) || 1, ux = (b.o.v.x * b.sign) / l, uy = (b.o.v.y * b.sign) / l;
        const step = Math.max(b.o.len, STEP_MIN) / settings.sens;
        const cells = (ux * (x - d.ax) + uy * (y - d.ay)) / step;
        // between two cells the piece follows the pointer
        viewOf(d.piece).slide.set(b.o.axis[0], b.o.axis[1], b.o.axis[2]).multiplyScalar(b.sign * S * THREE.MathUtils.clamp(cells, 0, 0.6));
        if (cells < 0.6) {
            drawMoveGuide(d.piece, opts, lock ? b : null);
            break;
        }
        const piece = d.piece;
        if (!game.move(piece, b.o.axis.map((v) => v * b.sign)))
            break;
        // the piece stands one step further on the screen; the next step waits for the pointer to go on
        d.ax += ux * step;
        d.ay += uy * step;
        d.lx = x;
        d.ly = y;
        d.lock = b.o;
        d.lockSign = b.sign;
        drawMoveGuide(piece, [b.o], b);
    }
}
/** Where a piece's middle is on the screen (pixels). */
function screenOf(piece) {
    return toScreen(centreOf(piece));
}
// a ring around the piece while it is being turned with the right button
const ring = document.createElement("div");
ring.className = "turnring hidden";
document.body.appendChild(ring);
function showRing(x, y, r) {
    ring.style.left = x - r + "px";
    ring.style.top = y - r + "px";
    ring.style.width = ring.style.height = 2 * r + "px";
    ring.classList.remove("hidden");
}
/** Turns the piece round the view axis with the pointer; a turn is made when it went far enough. */
function turnBy(t, piece, ang) {
    let d = ang - t.ang;
    if (d > Math.PI)
        d -= 2 * Math.PI;
    if (d < -Math.PI)
        d += 2 * Math.PI;
    t.ang = ang;
    t.acc += d;
    if (!t.live) {
        if (Math.abs(t.acc) < SPIN_START)
            return; // two fingers zooming always twist a little
        // screen y goes down, so a positive angle is clockwise for the player: round the axis going away
        const axis = gridAxes().fwd;
        t.live = { piece, axis, swing: viewOf(piece).swing(axis, 0, true), made: 0 };
    }
    const { axis, swing } = t.live, turns = (sign) => turnsOf(piece)(axis.map((v) => v * sign));
    if (Math.abs(t.acc) >= TURN_AT / settings.sens) {
        const sign = Math.sign(t.acc), quarters = turns(sign);
        if (quarters)
            game.rotate(piece, axis.map((v) => v * sign), quarters);
        else
            turnPiece(piece, axis, 0); // says why not
        t.live.made += (sign * quarters * Math.PI) / 2;
        t.acc -= sign * (Math.PI / 2);
    }
    swing.angle = t.live.made + t.acc * turns(Math.sign(t.acc));
}
/** The pointer lets go: the piece settles in the orientation it has. */
function endSpin(t) {
    if (!t.live)
        return;
    t.live.swing.angle = t.live.made;
    t.live.swing.held = false;
    t.live = undefined;
}
/** Turns the piece held by the edge along with the pointer. */
function turnTo(d, x, y) {
    const dx = x - d.x0, dy = y - d.y0, far = Math.hypot(dx, dy) * settings.sens;
    if (d.live && !d.live.state && far < TURN_START * 0.7) {
        // back where it was taken: free to go another way
        letTurn(d);
        drawTurnGuide(d.options);
    }
    if (!d.live) {
        if (far < TURN_START)
            return;
        const best = closest(d.options, dx, dy);
        if (!best) {
            // not along any of the paths shown: when it goes along one left out as of no use, says so (once)
            if (!d.told && far >= TURN_PX * TURN_ON && closest(turnOptions(d.piece, d.x0, d.y0, true), dx, dy)?.o.arcs?.every((t) => !t.quarters)) {
                d.told = true;
                turnPiece(d.piece, AXES3[0], 0);
            }
            return;
        }
        d.live = { o: best.o, swing: viewOf(d.piece).swing(best.o.axis, 0, true), state: 0 };
        d.done = true;
        drawTurnGuide([best.o], best);
    }
    // how far along the arc, from -1 (the turn back) to 1; beyond, the start comes along, so that going back
    // is felt at once
    const { o, swing, state } = d.live, l = len2(o.v), px = TURN_PX / settings.sens;
    const quarters = (sign) => o.arcs?.find((t) => t.sign === sign)?.quarters ?? 0;
    const go = (o.v.x * dx + o.v.y * dy) / l / px, part = THREE.MathUtils.clamp(go, quarters(-1) ? -1 : 0, quarters(1) ? 1 : 0);
    d.x0 += ((go - part) * px * o.v.x) / l;
    d.y0 += ((go - part) * px * o.v.y) / l;
    const sign = Math.sign(part);
    swing.angle = (part * quarters(sign) * Math.PI) / 2;
    // the game follows: the turn is made well before its end, and undone nearer the start
    const now = Math.abs(part) >= (sign === state ? TURN_OFF : TURN_ON) ? sign : 0;
    if (now === state)
        return;
    if (state)
        game.rotate(d.piece, o.axis.map((v) => -v * state), quarters(state));
    if (now)
        game.rotate(d.piece, o.axis.map((v) => v * now), quarters(now));
    d.live.state = now;
    drawTurnGuide([o], now ? { o, sign: now } : null);
}
/** The pointer lets the turn go: the piece settles in the orientation it has in the game. */
function letTurn(d) {
    if (!d.live)
        return;
    const { o, swing, state } = d.live;
    swing.angle = (state * (o.arcs?.find((t) => t.sign === state)?.quarters ?? 0) * Math.PI) / 2;
    swing.held = false;
    d.live = undefined;
}
function startGesture(e) {
    const hit = hitPiece(e.clientX, e.clientY);
    if (e.button === 2) {
        if (hit && !select(pieceOfHit(hit)))
            return false;
        if (!selected || !selected.onBoard)
            return false;
        const c = screenOf(selected);
        drag = { id: e.pointerId, piece: selected, kind: "rot", cx: c.x, cy: c.y, ang: Math.atan2(e.clientY - c.y, e.clientX - c.x), acc: 0 };
        showRing(c.x, c.y, zoneRadius());
        return true;
    }
    if (e.button !== 0)
        return false;
    const piece = activePiece(e.clientX, e.clientY, hit);
    if (!piece)
        return false;
    if (selected !== piece && !select(piece))
        return false; // another piece is held: the drag turns the view
    // pressed on another piece inside the active one's circle: a drag takes the active one, a click the other
    const hitPieceNow = hit && pieceOfHit(hit);
    const other = hitPieceNow && hitPieceNow !== piece ? hitPieceNow : null;
    const point = hit && !other ? hit.point.clone() : pointNear(piece, e.clientX, e.clientY);
    const z = grabZone(piece, e.clientX, e.clientY);
    const grabLocal = viewOf(piece).mesh.worldToLocal(point.clone());
    let d;
    if (z.edge && !e.shiftKey) {
        // taken by the edge: the drag turns it, one turn per drag
        const options = turnOptions(piece, e.clientX, e.clientY);
        d = drag = { id: e.pointerId, piece, kind: "edge", x0: e.clientX, y0: e.clientY, centre: z.c, done: false, options, grabLocal, px: e.clientX, py: e.clientY };
        drawTurnGuide(options);
    }
    else {
        d = beginMove(e.pointerId, piece, e.clientX, e.clientY, e.shiftKey);
        d.grabLocal = grabLocal;
    }
    d.other = other;
    d.off = !hit;
    d.sx = e.clientX;
    d.sy = e.clientY;
    return true;
}
/** Is (x, y) inside the piece's rotation circle (the outer ring of its zones)? */
function inCircle(piece, x, y) {
    if (!piece || !piece.onBoard || isLocked(piece))
        return false;
    const z = grabZone(piece, x, y);
    return Math.hypot(x - z.c.x, y - z.c.y) <= z.r;
}
/**
 * The piece the mouse works on: the selected one (else the one under the cursor so far) stays active
 * as long as the cursor is inside its rotation circle, even off the piece or over another one; out of
 * the circle, the piece under the cursor. With a piece selected no other one answers until it is let go
 * (setting zonesOne): no zones, no hand on them.
 */
function activePiece(x, y, hit) {
    if (inCircle(selected, x, y))
        return selected;
    if (selected && settings.zonesOne)
        return hit && pieceOfHit(hit) === selected ? selected : null;
    if (inCircle(hoverPiece, x, y))
        return hoverPiece;
    return hit ? pieceOfHit(hit) : null;
}
/** A point of the piece's middle plane (facing the camera) under the cursor: where it is held off the piece. */
function pointNear(piece, x, y) {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const c = centreOf(piece);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), c);
    return raycaster.ray.intersectPlane(plane, new THREE.Vector3()) || c;
}
// Middle or edge: a piece taken near its middle moves, taken by its edge it turns.
// The circle has one size on the screen, for every piece, figure, view and zoom: only the window counts.
const ZONE = { share: 0.135, min: 84, max: 120 }; // radius: share of the window's short side, in pixels
const zoneRadius = () => THREE.MathUtils.clamp(ZONE.share * Math.min(window.innerWidth, window.innerHeight), ZONE.min, ZONE.max);
const MIDDLE = 0.45; // share of the circle's radius that counts as the middle
const BALL = 1.15; // the ball the turns are drawn on, in circle radii (see turnOptions)
const STEP_MIN = 22; // the least the pointer goes for one cell, in pixels
// turning by the edge, in pixels of the pointer: from TURN_START the piece follows, at TURN_PX it is turned.
// The game counts the turn from the share TURN_ON on, and no more back under TURN_OFF.
const TURN_START = 8, TURN_PX = 80, TURN_ON = 0.4, TURN_OFF = 0.28;
const SPIN_START = 0.2; // round the view axis: the angle (radians) from which the piece follows
/** The piece's middle on the screen, its circle's radius, and whether (x, y) is out of the middle zone. */
function grabZone(piece, x, y) {
    const c = screenOf(piece), r = zoneRadius();
    return { c, r, edge: Math.hypot(x - c.x, y - c.y) > MIDDLE * r };
}
// the cursor tells which: move in the middle, turn on the edge
canvas.addEventListener("pointermove", (e) => {
    if (!gestures() || drag || e.buttons || menuOpen()) {
        if (menuOpen())
            hoverPiece = null;
        return;
    }
    const piece = activePiece(e.clientX, e.clientY, hitPiece(e.clientX, e.clientY));
    const zone = piece ? (grabZone(piece, e.clientX, e.clientY).edge ? "edge" : "middle") : "";
    canvas.dataset.zone = zone;
    hoverPiece = piece;
    hoverZone = zone;
});
window.addEventListener("pointermove", (e) => {
    if (pendingCard && e.pointerId === pendingCard.id && !drag) {
        // a card pulled up out of the tray: its piece comes under the pointer
        if (pendingCard.y - e.clientY > 30) {
            const p = pendingCard.piece;
            pendingCard = null;
            select(p);
            // start the drag from where the piece is on the screen, so it walks to the pointer
            const c = screenOf(p);
            beginMove(e.pointerId, p, c.x, c.y, false);
            dragTo(e.clientX, e.clientY);
        }
        return;
    }
    if (!drag || e.pointerId !== drag.id)
        return;
    drag.px = e.clientX;
    drag.py = e.clientY;
    if (drag.kind === "move") {
        // Shift pressed or released mid-drag: go on from here with the other moves
        if (e.shiftKey !== drag.depth && !drag.lock) {
            const g = drag.grabLocal;
            beginMove(drag.id, drag.piece, e.clientX, e.clientY, e.shiftKey).grabLocal = g;
        }
        dragTo(e.clientX, e.clientY);
    }
    else if (drag.kind === "edge") {
        turnTo(drag, e.clientX, e.clientY);
    }
    else {
        const dx = e.clientX - drag.cx, dy = e.clientY - drag.cy;
        if (Math.hypot(dx, dy) < 14)
            return; // too near the middle to tell the direction
        turnBy(drag, drag.piece, Math.atan2(dy, dx));
    }
});
function endDrag() {
    if (drag?.kind === "edge")
        letTurn(drag);
    else if (drag?.kind === "rot")
        endSpin(drag);
    else if (drag)
        viewOf(drag.piece).slide.set(0, 0, 0);
    drag = null;
    ring.classList.add("hidden");
    drawGuide([]);
    pendingCard = null;
    document.body.classList.remove("dragging");
}
window.addEventListener("pointerup", (e) => {
    if (!((drag && e.pointerId === drag.id) || (pendingCard && e.pointerId === pendingCard.id)))
        return;
    // a piece let go right out of the box goes back to the tray
    const out = settings.outToTray && drag && drag.kind === "move" && farOut(drag.piece) ? drag.piece : null;
    // a click (no move, no turn) inside the active piece's circle: on another piece selects that one, off
    // the pieces lets the active one go
    const click = drag && !(drag.kind === "move" && drag.lock) && !drag.done && Math.hypot(e.clientX - (drag.sx ?? NaN), e.clientY - (drag.sy ?? NaN)) < 10;
    const other = click ? drag?.other : null, off = click && !!drag?.off;
    endDrag();
    if (out)
        backToTray(out);
    if (other)
        select(other);
    if (off)
        letGo();
});
window.addEventListener("pointercancel", endDrag);
canvas.addEventListener("contextmenu", (e) => { if (gestures())
    e.preventDefault(); });
canvas.addEventListener("dblclick", (e) => {
    if (!gestures())
        return;
    const hit = hitPiece(e.clientX, e.clientY);
    if (hit) {
        if (selected !== pieceOfHit(hit) && !select(pieceOfHit(hit)))
            return;
        doRotate(e.shiftKey ? "spinL" : "spinR");
    }
});
// ------------------------------------------------------------------ frame loop
function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();
{
    const fa = freeArea();
    orbit.dist = fitDistance(fa.bottom - fa.top, fa.right - fa.left);
    orbit.shift = window.innerHeight / 2 - (fa.top + fa.bottom) / 2;
    orbit.shiftX = window.innerWidth / 2 - (fa.left + fa.right) / 2;
}
function renderThumb(group, radius, rect, clip, t, opts = {}) {
    const x = Math.max(rect.left, clip.left), y = Math.max(rect.top, clip.top);
    const r = Math.min(rect.right, clip.right), b = Math.min(rect.bottom, clip.bottom);
    if (r - x < 2 || b - y < 2)
        return;
    const H = window.innerHeight;
    // the label sits at the bottom of the card: draw the piece a bit higher
    const vw = rect.width, vh = rect.height - (opts.pad ?? THUMB_LABEL);
    renderer.setViewport(rect.left, H - rect.top - vh, vw, vh);
    renderer.setScissor(x, H - b, r - x, b - y);
    thumbCam.aspect = vw / vh;
    thumbCam.position.set(0, 0, thumbDistance(radius));
    thumbCam.lookAt(0, 0, 0);
    thumbCam.updateProjectionMatrix();
    thumbHolder.clear();
    thumbHolder.add(group);
    if (opts.rot)
        thumbHolder.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    else
        thumbHolder.rotation.copy(thumbTurn(t));
    renderer.clearDepth();
    renderer.render(thumbScene, thumbCam);
}
// At rest: the pieces on the board where they go, the camera done easing and drawn from the same place
// as the frame before. kuedroTest.settled() waits for 2 such frames in a row (drawn ones, so the
// matrices used to aim on the screen are the ones the pointer meets).
let restFrames = 0, lastOrbit = "";
function atRest() {
    const fa = drag && band ? band : freeArea(), h = window.innerHeight, w = window.innerWidth;
    const sig = [orbit.theta, orbit.phi, orbit.zoom].join();
    const same = sig === lastOrbit;
    lastOrbit = sig;
    const camOk = same && Math.abs(h / 2 - (fa.top + fa.bottom) / 2 - orbit.shift) < 0.5 && Math.abs(w / 2 - (fa.left + fa.right) / 2 - orbit.shiftX) < 0.5
        && Math.abs(fitDistance(fa.bottom - fa.top, fa.right - fa.left) * orbit.zoom - orbit.dist) < 0.01 * orbit.dist;
    return camOk && views.every((v) => v.piece.onBoard ? (!v.flying && !v.swinging && !v.reaction && !v.shine && !v.inTray && v.group.position.distanceTo(v.targetPos) < 0.01 && v.group.quaternion.angleTo(v.targetQuat) < 0.002) : v.inTray);
}
let last = performance.now();
function frame(now) {
    // never below 0: the first frame's time can be earlier than the page's own clock read when it started
    // (rAF gives the frame's start), and a negative step would throw the camera far off (k < 0 in updateCamera)
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (partyTime() !== null && party.surprise === "spin")
        orbit.theta += dt * ((Math.PI * 2) / party.seconds); // one turn round the figure
    updateCamera(dt);
    for (const v of views)
        v.update(dt, v.piece === selected, game.solved);
    if (overlapGroup.visible)
        overlapMat.opacity = 0.55 + 0.2 * Math.sin(now / 200);
    if (hintGroup.visible)
        hintMat.opacity = 0.32 + 0.16 * Math.sin(now / 260);
    if (holeMesh.visible)
        holeMat.opacity = 0.5 + 0.25 * Math.sin(now / 200);
    drawZones();
    if (selected && selected.onBoard) {
        const v = viewOf(selected);
        v.group.getWorldPosition(tmpV);
        selLight.position.copy(tmpV).add(camera.position.clone().sub(tmpV).setLength(S * 1.6));
        selLight.intensity = Math.PI * LOOK.selectLight * settings.light / LIGHT.normal;
        selLight.distance = S * LOOK.selectReach;
    }
    else
        selLight.intensity = 0;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    renderer.clear();
    // the figure picker and the solution dialog stand alone: the board, its figure and the pieces are
    // drawn only once the game starts (and not behind the menu when it is opened again)
    const menuOpen = !ui.goalPanel.classList.contains("hidden") || previewOpen();
    if (!menuOpen)
        renderer.render(scene, camera);
    restFrames = atRest() ? restFrames + 1 : 0;
    syncMenu(menuOpen);
    // card thumbnails: drawn into the canvas behind each transparent card
    renderer.setScissorTest(true);
    const t = now / 1000;
    const trayClip = ui.tray.getBoundingClientRect();
    for (const c of trayCards) {
        const v = viewOf(c.piece);
        if (!v.inTray)
            continue; // on the board or flying
        renderThumb(v.thumb, v.thumbRadius, c.el.getBoundingClientRect(), trayClip, t);
    }
    if (!ui.goalPanel.classList.contains("hidden")) {
        const clip = ui.goalGrid.getBoundingClientRect();
        goalCards.forEach((c, i) => renderThumb(goalThumbs[i].group, goalThumbs[i].radius, c.el.getBoundingClientRect(), clip, t));
    }
    if (previewOpen() && preview.sol && preview.jollyForm != null && formThumbs[preview.jollyForm]) {
        const ft = formThumbs[preview.jollyForm], jr = $("pvJollyCard").getBoundingClientRect();
        renderThumb(ft.group, ft.radius, jr, jr, t);
    }
    if (previewOpen() && preview.sol) {
        const r = $("pvView").getBoundingClientRect();
        // turning slowly by itself, but not while dragged
        if (!preview.drag)
            preview.yaw += dt * 0.35;
        renderThumb(preview.group, preview.radius, r, r, t, { pad: 0, rot: [preview.pitch, preview.yaw, 0] });
    }
    if (!ui.jollyPanel.classList.contains("hidden")) {
        const clip = ui.jollyGrid.getBoundingClientRect();
        formCards.forEach((c) => renderThumb(formThumbs[c.index].group, formThumbs[c.index].radius, c.el.getBoundingClientRect(), clip, t));
    }
    renderer.setScissorTest(false);
    requestAnimationFrame(frame);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({
    goal: goal && goal.name,
    pieces: game.pieces.map((p) => ({ b: p.onBoard, pos: p.pos, rot: p.rot, f: p.formIndex })),
    orbit: { t: orbit.theta, p: orbit.phi, z: orbit.zoom },
}));
function restore(d) {
    if (!d || !Array.isArray(d.pieces) || d.pieces.length !== game.pieces.length)
        return;
    if ((d.goal || null) !== (goal ? goal.name : null))
        return;
    d.pieces.forEach((s, i) => {
        const p = game.pieces[i];
        if (p.forms && game.jollyChoice.includes(s.f)) {
            p.formIndex = s.f;
            p.setCells(p.forms[s.f].cells);
            viewOf(p).rebuild();
        }
        p.onBoard = !!s.b;
        if (Array.isArray(s.pos))
            p.pos = s.pos;
        if (Number.isInteger(s.rot))
            p.rot = s.rot;
    });
    if (d.orbit) {
        orbit.theta = d.orbit.t;
        orbit.phi = d.orbit.p;
        orbit.zoom = d.orbit.z;
    }
    game.emit();
    forgetMoves();
}
if (hot?.ready)
    hot.ready(restore);
refresh();
// opened without a figure in the address: start from the figure picker
showSettings();
// opened without a figure, or a figure just chosen in the menu: the menu, for the photos and «Gioca»
// ------------------------------------------------------------------ pieces kept for the session
// The pieces on the board, per figure, kept in sessionStorage while the tab lives: a reload, or a trip to
// another figure and back, finds them where they were (a challenge too: its solution and its fixed pieces).
const SESSION_KEY = "kuedro.session." + (goal ? goal.name : "");
let restoring = false;
const packStep = (s) => ({ i: s.piece.index, pos: s.pos, rot: s.rot, form: s.formIndex });
const unpackSteps = (list = []) => list.map((s) => ({ piece: game.pieces[s.i], pos: s.pos, rot: s.rot, formIndex: s.form }))
    .filter((s) => s.piece && (s.formIndex == null || game.jollyChoice.includes(s.formIndex))); // a form no longer offered: back in the tray
function saveSession() {
    if (restoring)
        return;
    const data = {
        pieces: game.pieces.filter((p) => p.onBoard).map((p) => ({ i: p.index, pos: p.pos, rot: p.rot, form: p.isJolly ? p.formIndex : null })),
        locked: [...lockedPieces].filter((p) => p.onBoard).map((p) => p.index),
        start: { steps: start.steps.map(packStep), locked: start.locked },
        challenge: challenge.on ? { sol: game.goal?.solution, where: challenge.where, last: challenge.last, jollyForm: challenge.jollyForm } : null,
    };
    try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
    }
    catch { /* not kept */ }
}
function restoreSession() {
    let data = null;
    try {
        data = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    }
    catch { /* none */ }
    const list = unpackSteps(data?.pieces);
    if (!list.length)
        return false;
    restoring = true;
    const c = data?.challenge;
    if (c && c.sol && goal) {
        game.goal = { ...goal, solution: c.sol };
        challenge.on = true;
        Object.assign(challenge, { where: c.where, last: c.last, jollyForm: c.jollyForm });
        if (game.jolly)
            game.jolly.allowed = challenge.jollyOnly && c.jollyForm != null ? new Set([c.jollyForm]) : null;
    }
    if (data?.start)
        Object.assign(start, { steps: unpackSteps(data.start.steps), locked: data.start.locked });
    placeLayout(list);
    forgetMoves();
    for (const i of data?.locked || [])
        if (game.pieces[i])
            lockedPieces.add(game.pieces[i]);
    restoring = false;
    countKey = "";
    challengeUi();
    refresh();
    return true;
}
const restored = !new URLSearchParams(location.search).has("fresh") && restoreSession();
partyReady = true;
game.onChange(saveSession);
let menuAgain = false;
try {
    menuAgain = sessionStorage.getItem("kuedro.menu") === "1";
    sessionStorage.removeItem("kuedro.menu");
}
catch { }
// a figure just chosen: the dialog with the solution to play; opened with no figure: the figure picker
if (goals.length > 1 && menuAgain && goal)
    setPreview(true);
else if (goals.length > 1 && !restored && !new URLSearchParams(location.search).has("goal"))
    setGoalPanel(true);
requestAnimationFrame(frame);
