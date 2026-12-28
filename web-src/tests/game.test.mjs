import { test } from "node:test";
import assert from "node:assert/strict";
import { ROTATIONS, rotateIndex, Game, PARK_MAX, solve, levelFromUnityBlocks } from "../js/game.js";
import { LEVEL } from "../js/level-data.js";

const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** Puts the steps of a solution on the board. */
function apply(game, steps) {
  for (const s of steps) {
    if (s.formIndex != null) game.setJollyForm(s.formIndex);
    Object.assign(s.piece, { pos: s.pos, rot: s.rot, onBoard: true });
  }
  game.emit();
}

test("there are 24 distinct rotations", () => {
  assert.equal(ROTATIONS.length, 24);
  assert.equal(new Set(ROTATIONS.map((m) => m.join())).size, 24);
});

test("four quarter turns give the start, and a turn back undoes a turn", () => {
  for (let r = 0; r < 24; r++)
    for (const a of AXES) {
      let x = r;
      for (let i = 0; i < 4; i++) x = rotateIndex(x, a);
      assert.equal(x, r);
      assert.equal(rotateIndex(rotateIndex(r, a), a.map((v) => -v)), r);
    }
});

test("the level has 13 pieces with 64 cells, filling the 4x4x4 box", () => {
  const g = new Game(LEVEL);
  assert.equal(g.pieces.length, 13);
  assert.equal(g.pieces.reduce((s, p) => s + p.cells.length, 0), 64);
  assert.equal(LEVEL.jollyForms.length, 16);
});

test("rotating keeps the piece in place, clear empties the board", () => {
  const g = new Game(LEVEL);
  const p = g.pieces[1];
  g.placeFromTray(p);
  const before = JSON.stringify(p.pos);
  g.rotate(p, [0, 1, 0]);
  assert.equal(JSON.stringify(p.pos), before);
  g.clear();
  assert.ok(g.pieces.every((q) => !q.onBoard));
});

test("a piece taken from the tray is laid around the figure, not in it", () => {
  const g = new Game(LEVEL);
  for (const p of g.pieces) {
    g.placeFromTray(p);
    const cells = p.worldCells();
    assert.ok(cells.every((c) => !g.inside(c) && g.boxDistance(c) >= 1 && g.boxDistance(c) <= PARK_MAX), p.name);
    assert.equal(p.state, "outside");
  }
  // none on another
  const seen = new Set();
  for (const p of g.pieces) for (const c of p.worldCells()) { assert.ok(!seen.has(String(c))); seen.add(String(c)); }
  assert.equal(g.placedCount, 0);
});

test("a piece moved out of the box is reported as outside", () => {
  const g = new Game(LEVEL);
  const p = g.pieces[0];
  g.placeInFigure(p);
  for (let i = 0; i < 4; i++) g.move(p, [-1, 0, 0]);
  assert.equal(p.state, "outside");
});

test("a piece out of the figure does not make the pieces it crosses overlap", () => {
  const g = new Game(LEVEL);
  const [a, b] = g.pieces;
  g.placeInFigure(a);
  // b on a's cells but one cell lower than the box: out of it, and over a
  g.placeInFigure(b);
  const target = a.worldCells();
  let put = false;
  for (let r = 0; r < 24 && !put; r++)
    for (const pos of target) {
      const cells = b.worldCells(pos, r), keys = new Set(target.map(String));
      if (cells.some((c) => keys.has(String(c))) && cells.some((c) => !g.inside(c))) { b.pos = pos; b.rot = r; put = true; break; }
    }
  assert.ok(put);
  g.emit();
  assert.equal(b.state, "outside");
  assert.equal(a.state, "ok");
});

test("two pieces in the figure on the same cell overlap", () => {
  const g = new Game(LEVEL);
  const [a, b] = g.pieces;
  g.placeInFigure(a);
  g.placeInFigure(b);
  b.pos = a.pos.slice(); b.rot = a.rot;
  g.emit();
  if (b.worldCells().every((c) => g.inside(c))) { assert.equal(a.state, "overlap"); assert.equal(b.state, "overlap"); }
});

test("the solver solves the empty box", () => {
  const g = new Game(LEVEL);
  const steps = solve(g);
  assert.ok(steps, "a solution");
  assert.equal(steps.length, 13);
  apply(g, steps);
  assert.equal(g.filledCells, 64);
  assert.ok(g.solved);
});

test("the solver keeps the pieces already placed right", () => {
  const g = new Game(LEVEL);
  const full = solve(g);
  apply(g, full.slice(0, 3));
  const rest = solve(g);
  assert.ok(rest);
  assert.equal(rest.length, 10);
  apply(g, rest);
  assert.ok(g.solved);
});

test("Unity database rows become a level", () => {
  const rows = [
    ["I", "1", "I", 1, 3, 1, [[[1], [1], [1]]], JSON.stringify({ color: [1, 0, 0] })],
    ["J1", "13", "J", 1, 2, 2, "[[[1],[1]],[[1],[0]]]", null],
  ];
  const level = levelFromUnityBlocks(rows, [4, 4, 4]);
  assert.equal(level.pieces.length, 1);
  assert.deepEqual(level.pieces[0].cells, [[0, 0, -0], [1, 0, -0], [2, 0, -0]]);
  assert.deepEqual(level.pieces[0].color, [1, 0, 0]);
  assert.equal(level.jollyForms.length, 1);
  assert.equal(level.jollyForms[0].cells.length, 3);
});

// ---------------------------------------------------------------- target figures (Unity goals)
import { readFileSync } from "node:fs";
import { goalsFromUnity, hintFromSolution, readGoals, inDatabase, layoutOf } from "../js/game.js";

const GOALS = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));

test("data/goals.json has the figures of 64 cells, with counts and stored solutions", () => {
  assert.deepEqual(GOALS.map((g) => g.name), ["Square8x8", "Triangle", "Cube4x4x4", "Pyramid2", "Prism3D6x6x2", "ThreeCubes", "RockHorns"]);
  for (const g of GOALS) {
    assert.equal(g.cells.length, 64, g.name);
    assert.ok(g.solutions > 0, g.name);
    assert.equal(Object.keys(g.solution).length, 13, g.name);
  }
});

test("the game's own figures: all their solutions come with them, each a different whole one", () => {
  const own = readGoals(GOALS).filter((g) => !inDatabase(g));
  assert.deepEqual(own.map((g) => g.name), ["RockHorns"]);
  for (const goal of own) {
    assert.equal(goal.stored.length, goal.solutions);
    assert.equal(new Set(goal.layouts).size, goal.solutions);
    assert.deepEqual(goal.stored[0], goal.solution);
    for (const [i, solution] of goal.stored.entries()) {
      assert.equal(layoutOf(goal.cells, solution), goal.layouts[i]);
      assert.equal(hintFromSolution(new Game(LEVEL, { ...goal, solution }))?.length, 13, `${goal.name} ${i}`);
    }
    // and there are no others
    const { rows, ncol } = partialProblem(new Game(LEVEL, goal), []);
    assert.deepEqual(countCovers(rows, ncol), { count: goal.solutions, complete: true });
  }
});

for (const goal of GOALS) {
  test(`${goal.name}: the stored solution fits the pieces and fills the figure`, () => {
    const g = new Game(LEVEL, goal);
    const steps = hintFromSolution(g);
    assert.equal(steps.length, 13);
    apply(g, steps);
    assert.ok(g.solved);
  });

  test(`${goal.name}: the solver finds a solution too`, () => {
    const g = new Game(LEVEL, goal);
    const steps = solve(g);
    assert.ok(steps);
    apply(g, steps);
    assert.ok(g.solved);
  });
}

test("a hint follows the stored solution, and gives way to the solver when the board differs", () => {
  const goal = GOALS.find((g) => g.name === "Square8x8");
  const g = new Game(LEVEL, goal);
  apply(g, hintFromSolution(g).slice(0, 2));
  assert.equal(hintFromSolution(g).length, 11);
  // a correct placement that is not the stored one
  g.clear();
  const other = solve(g).find((s) => {
    const cells = s.piece.worldCells(s.pos, s.rot);
    return cells.map(String).sort().join() !== goal.solution[s.piece.isJolly ? "J" : s.piece.name].map(String).sort().join();
  });
  assert.ok(other, "the solver found a different placement");
  apply(g, [other]);
  assert.equal(hintFromSolution(g), null);
  assert.ok(solve(g), "the solver still finds a way");
});

test("Unity goal rows become figures: plane 0 on top, cell ids from hashSeeds", () => {
  const rows = [{ name: "Tiny", cols: "2", rows: "1", planes: "2", hashSeeds: "[ [ [ 1, 0 ] ], [ [ 2, 3 ] ] ]", level: "7", "count(goal)": "5" }];
  const sols = [{ goal: "Tiny", hash_A: "0102", hash_B: "0300" }];
  const [g] = goalsFromUnity(rows, sols);
  assert.equal(g.level, 7);
  assert.equal(g.solutions, 5);
  assert.deepEqual(g.cells, [[0, 1, 0], [0, 0, 0], [1, 0, 0]]);
  assert.deepEqual(g.solution, { A: [[0, 1, 0], [0, 0, 0]], B: [[1, 0, 0]] });
});

// ---------------------------------------------------------------- solutions still possible
import { coverProblem, countCovers } from "../js/game.js";

test("countCovers counts exact covers and stops at the step limit", () => {
  // columns 0..3, rows: {0,1} {2,3} {0,2} {1,3} {0,1,2,3} -> covers: {01,23} {02,13} {0123}
  const rows = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 1, 2, 3]];
  assert.deepEqual(countCovers(rows, 4), { count: 3, complete: true });
  assert.equal(countCovers(rows, 4, { maxNodes: 1 }).complete, false);
  assert.deepEqual(countCovers([], 0), { count: 1, complete: true });
});

test("the count follows the board: fewer solutions as pieces go in, 1 when one piece is missing, 0 when stuck", () => {
  const goal = GOALS.find((g) => g.name === "Prism3D6x6x2");
  const g = new Game(LEVEL, goal);
  const steps = hintFromSolution(g);
  const count = () => { const { rows, ncol } = coverProblem(g); return countCovers(rows, ncol).count; };
  apply(g, steps.slice(0, 2));
  const two = count();
  assert.ok(two >= 1);
  apply(g, steps.slice(2, 4));
  const four = count();
  assert.ok(four >= 1 && four <= two);
  apply(g, steps.slice(4, 12));
  assert.equal(count(), 1, "only the last piece is missing");
  // stuck: on the square, the X next to a corner leaves the corner cell alone
  const sq = new Game(LEVEL, GOALS.find((x) => x.name === "Square8x8"));
  const X = sq.pieces.find((p) => p.name === "X");
  Object.assign(X, { pos: [1, 0, 1], rot: 0, onBoard: true });
  sq.emit();
  assert.equal(X.state, "ok");
  const { rows, ncol } = coverProblem(sq);
  assert.deepEqual(countCovers(rows, ncol), { count: 0, complete: true });
});

import { hintCandidates, mixedHintPiece } from "../js/game.js";

test("a hint for a piece in the figure: as if it were not there, also in the question to the database", async () => {
  const { placedHashes } = await import("../js/game.js");
  const g = new Game(LEVEL, GOALS.find((x) => x.name === "Square8x8"));
  const steps = hintFromSolution(g), p = steps[0].piece;
  apply(g, steps.slice(0, 5));
  const others = placedHashes(g).filter(([c]) => c !== "hash_" + p.name);
  assert.equal(others.length, 4);
  assert.deepEqual(placedHashes(g, p), others);
  // laid somewhere else in the figure: the stored solution's place is still the first
  const wrong = hintCandidates(g, p).find((c) => !c.stored);
  Object.assign(p, { pos: wrong.pos, rot: wrong.rot });
  g.evaluate();
  assert.equal(p.state, "ok");
  assert.equal(hintFromSolution(g), null, "counted, it breaks the stored solution");
  const again = hintCandidates(g, p);
  assert.ok(again[0].stored);
  assert.equal(again[0].k, g.goal.solution[p.name].map(String).sort().join("|"));
  assert.ok(again.some((c) => c.k === wrong.k), "where it lies is one of its places");
  assert.deepEqual(placedHashes(g, p), others);
});

test("mixed hint: a piece out of its place comes before those in the tray", () => {
  const g = new Game(LEVEL, GOALS.find((x) => x.name === "Square8x8"));
  const steps = hintFromSolution(g);
  assert.equal(mixedHintPiece(g, null), steps[0].piece, "all in the tray: the next of the solution");
  apply(g, steps.slice(0, 4));
  const [placed, a, b] = [steps[0].piece, steps[8].piece, steps[10].piece];
  assert.equal(mixedHintPiece(g, placed), placed, "the one in hand, even well placed");
  g.placeFromTray(b);
  g.placeFromTray(a);
  assert.equal(mixedHintPiece(g, null), a, "two out of the figure: the first of the solution");
  assert.equal(mixedHintPiece(g, b), b, "the one in hand first");
  assert.equal(mixedHintPiece(g, placed), placed, "also with others out of the figure");
  apply(g, steps);
  assert.equal(mixedHintPiece(g, null), null, "figure done");
});

test("hint places: the stored solution's place comes first and leads to a solution", () => {
  const goal = GOALS.find((g) => g.name === "Square8x8");
  const g = new Game(LEVEL, goal);
  apply(g, hintFromSolution(g).slice(0, 6));
  const p = hintFromSolution(g)[0].piece;
  const cands = hintCandidates(g, p);
  assert.ok(cands.length > 1);
  const key = (cells) => cells.map(String).sort().join("|");
  assert.equal(key(cands[0].cells), key(goal.solution[p.isJolly ? "J" : p.name]));
  assert.equal(new Set(cands.map((c) => key(c.cells))).size, cands.length, "each place once");
  const one = (c) => { const { rows, ncol } = coverProblem(g, { piece: p, cells: c.cells }); return countCovers(rows, ncol, { limit: 1 }); };
  assert.deepEqual(one(cands[0]), { count: 1, complete: true });
  // some places cannot lead to a solution: the hint skips them
  assert.ok(cands.some((c) => one(c).count === 0));
});

test("a flat figure offers only the flat forms of the jolly", () => {
  const flat = ["MI", "ML", "MN", "MP", "MU", "MV", "MW", "MZ"];
  const own = readGoals(JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url))));
  for (const goal of own) {
    const g = new Game(LEVEL, goal), names = g.jollyChoice.map((i) => LEVEL.jollyForms[i].name);
    const isFlat = ["Square8x8", "Triangle"].includes(goal.name);
    assert.deepEqual(names, isFlat ? flat : LEVEL.jollyForms.map((f) => f.name), goal.name);
    assert.equal(g.jolly.formIndex, g.jollyChoice[0], goal.name); // it starts in a form that is offered
    assert.deepEqual(g.jolly.cells, LEVEL.jollyForms[g.jollyChoice[0]].cells, goal.name);
  }
});

test("a figure standing in one plane is flat too", () => {
  const cells = Array.from({ length: 64 }, (_, i) => [i % 8, Math.floor(i / 8), 3]);
  assert.equal(new Game(LEVEL, { name: "Wall", cells }).jollyChoice.length, 8);
});

test("jolly hint places cover every form", () => {
  const g = new Game(LEVEL, GOALS.find((x) => x.name === "Cube4x4x4"));
  const cands = hintCandidates(g, g.jolly);
  const keys = new Set(cands.map((c) => c.cells.map(String).sort().join("|")));
  // every form can be placed (a form that is a turned copy of another shares its places)
  g.jolly.forms.forEach((f, i) => {
    g.setJollyForm(i);
    const cells = g.jolly.worldCells(g.targetCells[0], 0);
    if (cells.every((c) => g.inside(c))) assert.ok(keys.has(cells.map(String).sort().join("|")), f.name);
  });
});

import { findLayouts } from "../js/game.js";
import { homography, project, splitColours } from "../js/photo.js";

for (const name of ["Square8x8", "Triangle"]) {
  test(`${name}: the cells of some pieces of the stored solution give back layouts that include it`, () => {
    const goal = GOALS.find((g) => g.name === name);
    const g = new Game(LEVEL, goal);
    const pick = ["X", "T", "U", "W", "J"].filter((n) => goal.solution[n]);
    const cells = pick.flatMap((n) => goal.solution[n]);
    const { layouts } = findLayouts(g, cells, { limit: 200 });
    assert.ok(layouts.length >= 1);
    const k = (c) => c.join();
    const want = new Set(cells.map(k));
    for (const L of layouts) {
      // each layout covers exactly the cells, no piece twice
      const got = [];
      for (const s of L) {
        const p = s.piece, saved = p.cells, piv = p.pivot;
        if (p.isJolly) p.setCells(p.forms[s.formIndex].cells);
        got.push(...p.worldCells(s.pos, s.rot).map(k));
        p.setCells(saved); p.pivot = piv;
      }
      assert.equal(got.length, want.size);
      assert.ok(got.every((x) => want.has(x)));
      assert.equal(new Set(L.map((s) => s.piece)).size, L.length);
    }
    const original = pick.map((n) => (n === "J" ? "J" : n)).sort().join();
    assert.ok(layouts.some((L) => L.map((s) => (s.piece.isJolly ? "J" : s.piece.name)).sort().join() === original), "the original pieces are among the layouts");
  });
}

test("photo: the homography maps the four corners and the middle of a square", () => {
  const img = [[100, 50], [400, 80], [420, 390], [60, 360]];
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], img);
  for (const [i, c] of [[0, 0], [1, 0], [1, 1], [0, 1]].entries()) {
    const [x, y] = project(H, c);
    assert.ok(Math.abs(x - img[i][0]) < 1e-6 && Math.abs(y - img[i][1]) < 1e-6);
  }
  const back = homography(img, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const [u, v] = project(back, project(H, [0.3, 0.7]));
  assert.ok(Math.abs(u - 0.3) < 1e-9 && Math.abs(v - 0.7) < 1e-9);
});

test("photo: red pieces and a pale box split in two groups, the red ones taken as pieces", () => {
  const red = [0.8, 0.15, 0.15], box = [0.9, 0.86, 0.78];
  const cols = [red, box, red, box, box, [0.75, 0.2, 0.18], [0.85, 0.82, 0.75]];
  assert.deepEqual(splitColours(cols), [true, false, true, false, false, true, false]);
});

import { partialProblem } from "../js/game.js";

for (const name of ["Square8x8", "Cube4x4x4", "Pyramid2"]) {
  test(`${name}: a board built from part of the stored solution has a whole solution that keeps it`, () => {
    const goal = GOALS.find((g) => g.name === name);
    const g = new Game(LEVEL, goal);
    const built = ["X", "T", "U", "J"].flatMap((n) => goal.solution[n]);
    const { rows, ncol, meta } = partialProblem(g, built);
    const r = countCovers(rows, ncol, { limit: 1, keep: true, maxNodes: 3000000 });
    assert.equal(r.count, 1);
    const used = r.first.map((i) => meta[i]);
    assert.equal(used.length, 13);
    // the pieces marked as built cover exactly the built cells
    const k = (c) => c.join(), want = new Set(built.map(k)), got = [];
    for (const m of used.filter((m) => m.built)) {
      const p = g.pieces[m.pi], saved = p.cells;
      if (p.isJolly) p.setCells(p.forms[m.formIndex].cells);
      got.push(...p.worldCells(m.pos, m.rot).map(k));
      p.setCells(saved);
    }
    assert.equal(got.length, want.size);
    assert.ok(got.every((x) => want.has(x)));
  });
}

test("Square8x8: a single cell built alone has no solution", () => {
  const goal = GOALS.find((g) => g.name === "Square8x8");
  const g = new Game(LEVEL, goal);
  const { rows, ncol } = partialProblem(g, [[3, 0, 3]]);
  const r = countCovers(rows, ncol, { limit: 1, maxNodes: 3000000 });
  assert.equal(r.count, 0);
  assert.ok(r.complete);
});

import { cameraFromBase } from "../js/photo.js";

test("photo at an angle: from the base's four corners the camera is found again, heights included", () => {
  // a camera looking down at 40 degrees from a corner, 1000 pixels of focal length, on a 1200 x 900 picture
  const W = 1200, Hh = 900, f = 1000;
  const look = (eye, at) => {
    const fw = at.map((v, i) => v - eye[i]), lf = Math.hypot(...fw), z = fw.map((v) => v / lf);
    const up = [0, 1, 0];
    let x = [z[1] * up[2] - z[2] * up[1], z[2] * up[0] - z[0] * up[2], z[0] * up[1] - z[1] * up[0]];
    const lx = Math.hypot(...x); x = x.map((v) => v / lx);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return (P) => {
      const d = P.map((v, i) => v - eye[i]);
      const c = [x, y, z].map((a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]);
      return [W / 2 + (f * c[0]) / c[2], Hh / 2 + (f * c[1]) / c[2]];
    };
  };
  // world: X right, Y up, Z toward the camera side; the base 4 x 4 cells
  const cam = look([11, 9, 12], [2, 1, 2]);
  const base = [[0, 0], [4, 0], [4, 4], [0, 4]];
  const img = base.map(([X, Z]) => cam([X, 0, Z]));
  const Hm = homography(base, img);
  const c = cameraFromBase(Hm, W, Hh);
  assert.ok(Math.abs(c.f - f) / f < 0.02, "focal length " + c.f);
  for (const P of [[0, 3, 0], [4, 4, 4], [2, 1.5, 3], [1, 2, 4]]) {
    const [u, v] = c.project(P), [u0, v0] = cam(P);
    assert.ok(Math.hypot(u - u0, v - v0) < 2, `point ${P}: ${u},${v} vs ${u0},${v0}`);
  }
});

test("Cube4x4x4: cells hidden in the photos may be full or empty; a built cell alone still has no solution", () => {
  const goal = GOALS.find((g) => g.name === "Cube4x4x4");
  const g = new Game(LEVEL, goal);
  const built = ["X", "T"].flatMap((n) => goal.solution[n]);
  // half of the built cells seen, the other half hidden (with a few more cells hidden around)
  const sure = built.filter((_, i) => i % 2 === 0), hidden = built.filter((_, i) => i % 2 === 1).concat(goal.solution.U);
  const r = countCovers(...Object.values(partialProblem(g, sure, hidden)).slice(0, 2), { limit: 1, maxNodes: 3000000 });
  assert.equal(r.count, 1);
  const lone = partialProblem(g, [[1, 1, 1]], []);
  assert.equal(countCovers(lone.rows, lone.ncol, { limit: 1, maxNodes: 3000000 }).count, 0);
});

test("an all-red photo (lit and shaded faces of the same wood) is all pieces", () => {
  const cols = [];
  for (let i = 0; i < 30; i++) cols.push([0.9, 0.12, 0.12], [0.62, 0.06, 0.08], [0.95, 0.35, 0.3]);
  assert.ok(splitColours(cols).every(Boolean));
  // red pieces on a white table still split
  const mix = [...cols.slice(0, 20), ...Array(20).fill([0.95, 0.94, 0.92])];
  const on = splitColours(mix);
  assert.ok(on.slice(0, 20).every(Boolean) && !on.slice(20).some(Boolean));
});

test("a photo from far away with roughly marked corners still has up going up", () => {
  // the corners of a 4 x 4 base on a real photo of the cube (1200 x 896), marked by hand
  const c = [[740, 900], [1200, 620], [1660, 960], [1200, 1240]].map(([x, y]) => [x * 0.6, y * 0.6]);
  const cam = cameraFromBase(homography([[0, 0], [4, 0], [4, 4], [0, 4]], c), 1200, 896, 1, [4, 4]);
  for (const [x, z] of [[0, 0], [4, 0], [4, 4], [0, 4], [2, 2]]) {
    const a = cam.project([x, 0, z]), b = cam.project([x, 4, z]);
    assert.ok(b[1] < a[1] - 100, `the top above (${x}, ${z})`);
  }
  // the corners are kept
  c.forEach((p, i) => { const q = cam.project([[0, 0], [4, 0], [4, 4], [0, 4]][i].flatMap((v, k) => (k ? [0, v] : [v]))); assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 15); });
});

import { findCorners } from "../js/photo.js";
/** A white picture with polygons painted in: [[points], [r, g, b]]. */
function paint(w, h, polys) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const inside = (pts, x, y) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
      if ((pts[i][1] > y) !== (pts[j][1] > y) && x < ((pts[j][0] - pts[i][0]) * (y - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c;
    return c;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    for (const [pts, col] of polys) if (inside(pts, x + 0.5, y + 0.5)) { const i = (y * w + x) * 4; data[i] = col[0]; data[i + 1] = col[1]; data[i + 2] = col[2]; }
  return { width: w, height: h, data };
}
const near = (a, b, tol) => a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < tol);

test("the corners of a board seen from above are found by themselves", () => {
  const q = [[150, 90], [640, 110], [700, 520], [90, 480]];
  const img = paint(800, 600, [[q, [205, 40, 45]], [[[60, 500], [720, 540], [700, 590], [40, 560]], [120, 120, 120]]]); // and a grey shadow
  const c = findCorners(img, "top");
  assert.ok(c && near(c, q, 12), JSON.stringify(c));
});

test("the base of a box seen at 3/4 is found, the hidden back corner too", () => {
  // a 4 x 4 x 4 box from a camera above, faces in three shades of red
  const eye = [11, 10, 13], at = [2, 1.5, 2], f = 900, W = 1000, Hh = 800;
  const sub = (a, b) => a.map((v, i) => v - b[i]), cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nz = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const fw = nz(sub(at, eye)), right = nz(cr(fw, [0, 1, 0])), down = cr(fw, right);
  const P = (p) => { const d = sub(p, eye), dot = (u) => d[0] * u[0] + d[1] * u[1] + d[2] * u[2]; return [W / 2 + (f * dot(right)) / dot(fw), Hh / 2 + (f * dot(down)) / dot(fw)]; };
  const top = [[0, 4, 0], [4, 4, 0], [4, 4, 4], [0, 4, 4]].map(P);
  const sideX = [[4, 0, 0], [4, 4, 0], [4, 4, 4], [4, 0, 4]].map(P), sideZ = [[0, 0, 4], [4, 0, 4], [4, 4, 4], [0, 4, 4]].map(P);
  const img = paint(W, Hh, [[top, [235, 70, 75]], [sideX, [185, 35, 40]], [sideZ, [150, 25, 30]]]);
  const c = findCorners(img, "angle", true, [4, 4, 4]);
  // back, right, front, left: the base corners (0,0), (4,0), (4,4), (0,4) in some turn
  const base = [[0, 0, 0], [4, 0, 0], [4, 0, 4], [0, 0, 4]].map(P);
  const ok = [0, 1, 2, 3].some((t) => near(c, base.map((_, i) => base[(i + t) % 4]), 25));
  assert.ok(ok, JSON.stringify({ c, base }));
});

import { detectCells } from "../js/photo.js";
test("in a box of the pieces' red, the empty bottom is told by its lack of edges", () => {
  // 8 x 8 cells of 50 px; pieces are 4 x 1 bars with grooves around them, the bottom two rows empty
  const S = 50, W = 8 * S + 40, data = new Uint8ClampedArray(W * W * 4).fill(255);
  const id = (a, b) => (b >= 6 ? -1 : Math.floor(a / 4) + 2 * b);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const a = Math.floor((x - 20) / S), b = Math.floor((y - 20) / S), o = (y * W + x) * 4;
    if (a < 0 || b < 0 || a > 7 || b > 7) continue;
    const light = 0.86 + 0.14 * (x / W); // light from one side
    let c = id(a, b) < 0 ? [150, 28, 32] : [215 * light, 42 * light, 48 * light];
    // a groove (dark line) where two pieces, or a piece and the bottom, meet
    const fx = (x - 20) / S - a, fy = (y - 20) / S - b;
    const groove = (fx < 0.05 && a > 0 && id(a - 1, b) !== id(a, b)) || (fx > 0.95 && a < 7 && id(a + 1, b) !== id(a, b))
      || (fy < 0.05 && b > 0 && id(a, b - 1) !== id(a, b)) || (fy > 0.95 && b < 7 && id(a, b + 1) !== id(a, b));
    if (groove) c = [90, 15, 18];
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2];
  }
  const img = { width: W, height: W, data };
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], [[20, 20], [20 + 8 * S, 20], [20 + 8 * S, 20 + 8 * S], [20, 20 + 8 * S]]);
  const { cells, on } = detectCells(img, H, 8, 8, () => true);
  const wrong = cells.filter(([a, b], i) => on[i] !== (b < 6));
  assert.equal(wrong.length, 0, JSON.stringify(wrong));
  // the board full: every cell a piece
  const H6 = homography([[0, 0], [1, 0], [1, 1], [0, 1]], [[20, 20], [20 + 8 * S, 20], [20 + 8 * S, 20 + 6 * S], [20, 20 + 6 * S]]);
  const full = detectCells(img, H6, 8, 6, () => true);
  assert.ok(full.on.every(Boolean));
});

test("photo: a camera around the figure, and the base corners giving it back", async () => {
  const { orbitCamera, homography, cameraFromBase, edgeFit } = await import("../js/photo.js");
  const W = 900, H = 1200, size = [4, 4, 4];
  const cam = orbitCamera([0.7, 0.8, 0.5, 0.05, 30, -40, 0.2], W, H, size);
  // up goes up the picture, and the centre of the figure is where it was asked
  const c = cam.project([2, 2, 2]);
  assert.ok(Math.hypot(c[0] - (W / 2 + 30), c[1] - (H / 2 - 40)) < 1e-6);
  assert.ok(cam.project([2, 4, 2])[1] < cam.project([2, 0, 2])[1]);
  // its base corners, as marked on the photo, give the same camera (focal length and heights)
  const base = [[0, 0], [4, 0], [4, 4], [0, 4]];
  const back = cameraFromBase(homography(base, base.map(([X, Z]) => cam.project([X, 0, Z]))), W, H, 1, [4, 4]);
  assert.ok(Math.abs(back.f - cam.f) / cam.f < 1e-3);
  for (const P of [[0, 4, 0], [4, 4, 4], [1, 2, 3]]) {
    const a = cam.project(P), b = back.project(P);
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5, `point ${P}`);
  }
  // edges along the figure's lines all meet their vanishing points; edges across them do not
  const along = [], across = [];
  for (const [P, D] of [[[0, 0, 0], [1, 0, 0]], [[4, 1, 0], [0, 1, 0]], [[0, 2, 1], [0, 0, 1]]]) {
    const a = cam.project(P), b = cam.project(P.map((p, i) => p + D[i]));
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    along.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d[0], d[1]]);
    const r = [Math.cos(0.4) * d[0] - Math.sin(0.4) * d[1], Math.sin(0.4) * d[0] + Math.cos(0.4) * d[1]];
    across.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, r[0], r[1]]);
  }
  assert.ok(edgeFit(cam, along, W, H) > 0.99);
  assert.ok(edgeFit(cam, across, W, H) < 0.2);
});

test("challenge: a stored solution laid but for the pieces left to find; the jolly kept to its form", async () => {
  const { Game, challengeFrom, coverProblem, countCovers, hintFromSolution } = await import("../js/game.js");
  const { LEVEL: L } = await import("../js/level-data.js");
  const fs = await import("node:fs");
  const goals = JSON.parse(fs.readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));
  for (const g of goals) {
    const game = new Game(L, g);
    let r = 0.123;
    const rng = () => (r = (r * 9301 + 49297) % 233280 / 233280);
    const c = challengeFrom(game, g.solution, 3, rng);
    assert.equal(c.missing.length, 3, g.name);
    assert.equal(c.placed.length, game.pieces.length - 3);
    for (const s of c.placed) {
      if (s.piece.isJolly) game.setJollyForm(s.formIndex);
      s.piece.pos = s.pos; s.piece.rot = s.rot; s.piece.onBoard = true;
    }
    game.emit();
    // every piece laid in place, on the cells the database gives it
    for (const s of c.placed) {
      assert.equal(s.piece.state, "ok");
      const want = g.solution[s.piece.isJolly ? "J" : s.piece.name].map(String).sort().join("|");
      assert.equal(s.piece.worldCells().map(String).sort().join("|"), want, `${g.name} ${s.piece.name}`);
    }
    // the jolly held to the form of the solution: still solvable, and the hints follow the solution
    if (game.jolly) game.jolly.allowed = new Set([c.jollyForm]);
    if (!game.jolly.onBoard) assert.deepEqual(game.jolly.formIndices(), [c.jollyForm]);
    const { rows, ncol } = coverProblem(game);
    assert.ok(countCovers(rows, ncol, { limit: 1, maxNodes: 2e6 }).count >= 1, g.name);
    assert.equal(hintFromSolution(game).length, 3);
  }
});

test("goals: every stored solution of a goal kept, the first for the hints", async () => {
  const { goalsFromUnity } = await import("../js/game.js");
  const rows = [{ name: "Bar", level: 0, hashSeeds: "[[[1,2,3,4]]]", "count(goal)": 2 }];
  const sols = [{ goal: "Bar", hash_I: "01020304" }, { goal: "Bar", hash_I: "04030201" }];
  const [g] = goalsFromUnity(rows, sols);
  assert.equal(g.stored.length, 2);
  assert.deepEqual(g.solution, g.stored[0]);
  const [one] = goalsFromUnity(rows, sols.slice(0, 1));
  assert.ok(one.solution && !one.stored);
});

test("database hashes: the pieces placed as the Unity game's hash_ columns, and back", async () => {
  const { Game, challengeFrom, placedHashes, countSql, solutionFromRow } = await import("../js/game.js");
  const { LEVEL: L } = await import("../js/level-data.js");
  const fs = await import("node:fs");
  const goals = JSON.parse(fs.readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));
  for (const g of goals.filter((g) => g.ids)) {
    const game = new Game(L, g);
    assert.deepEqual(placedHashes(game), []);
    for (const s of challengeFrom(game, g.solution, 0).placed) {
      if (s.piece.isJolly) game.setJollyForm(s.formIndex);
      Object.assign(s.piece, { pos: s.pos, rot: s.rot, onBoard: true });
    }
    game.emit();
    const h = placedHashes(game);
    assert.equal(h.length, 13, g.name);
    // 2 digits a cell from the lowest, "00" after the 4 cubes of O (Mino.getHash)
    for (const [c, v] of h) {
      assert.match(v, /^\d{10}$/, `${g.name} ${c}`);
      const ids = v.match(/\d\d/g).map(Number).filter((n) => n > 0);
      assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
    }
    assert.ok(h.find(([c]) => c === "hash_O")[1].endsWith("00"));
    assert.ok(h.some(([c]) => c === "hash_J"));
    const back = solutionFromRow(g, Object.fromEntries(h));
    for (const [n, cs] of Object.entries(g.solution)) assert.equal(back[n].map(String).sort().join("|"), cs.map(String).sort().join("|"), `${g.name} ${n}`);
    // the same row with the hashes read as numbers (the leading zero lost) gives the same solution
    const asNumbers = solutionFromRow(g, Object.fromEntries(h.map(([c, v]) => [c, Number(v)])));
    assert.deepEqual(asNumbers, back, `${g.name}: hashes as numbers`);
    assert.equal(countSql(g.name, h.slice(0, 2)), `SELECT COUNT(*) AS n FROM solutions WHERE goal='${g.name}' AND ${h[0][0]}='${h[0][1]}' AND ${h[1][0]}='${h[1][1]}'`);
  }
  assert.equal(countSql("A'B", [["hash_X; DROP", "1"], ["hash_T", "x1"]]), "SELECT COUNT(*) AS n FROM solutions WHERE goal='A''B'");
});

test("hidden empty cells: an empty cell walled in on all 6 sides, not one seen along an axis", async () => {
  const { hiddenEmptyCells } = await import("../js/game.js");
  const box = [];
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) box.push([x, y, z]);
  const k = (c) => c.join();
  const all = new Set(box.map(k));
  all.delete("1,1,1");
  assert.deepEqual(hiddenEmptyCells(box, all), [[1, 1, 1]]);
  // a tunnel from the centre to a face: seen
  all.delete("1,1,0");
  assert.deepEqual(hiddenEmptyCells(box, all), []);
  // nothing placed: nothing hidden
  assert.deepEqual(hiddenEmptyCells(box, new Set()), []);
});

test("fewerPieces: a start with some pieces fewer, the jolly first", async () => {
  const { fewerPieces } = await import("../js/game.js");
  const start = ["A", "B", "J", "C"].map((name) => ({ piece: { name, isJolly: name === "J" } }));
  const names = (l) => l.map((s) => s.piece.name).join("");
  assert.equal(names(fewerPieces(start, 0)), "ABJC");
  assert.equal(names(fewerPieces(start, 1)), "ABC");
  assert.equal(names(fewerPieces(start, 2, () => 0)), "BC");
  assert.equal(names(fewerPieces(start, 9)), "");
  assert.equal(names(start), "ABJC"); // the start itself is not touched
});

test("usefulTurns: only the orientations the figure has a use for, and none out of reach", async () => {
  const { usefulTurns } = await import("../js/game.js");
  const axes = [...AXES, ...AXES.map((a) => a.map((v) => -v))];
  const flat = new Game(LEVEL, GOALS.find((g) => g.name === "Square8x8"));
  const cube = new Game(LEVEL, GOALS.find((g) => g.name === "Cube4x4x4"));
  const piece = (g, name) => g.pieces.find((p) => p.name === name);
  const height = (p) => new Set(p.worldCells().map((c) => c[1])).size;
  // a flat figure: a turn that would stand the piece up goes on to the other face
  const L = piece(flat, "L");
  L.rot = ROTATIONS.findIndex((_, r) => height({ worldCells: () => L.worldCells([0, 0, 0], r) }) === 1);
  for (const a of axes) {
    const n = usefulTurns(flat, L)(a), was = L.rot;
    assert.equal(n, a[1] ? 1 : 2);
    flat.rotate(L, a, n);
    assert.equal(height(L), 1);
    L.rot = was;
  }
  // the cross lying flat looks the same whatever the turn: half way round, never no turn
  const X = piece(flat, "X");
  X.rot = ROTATIONS.findIndex((_, r) => height({ worldCells: () => X.worldCells([0, 0, 0], r) }) === 1);
  assert.deepEqual(axes.map(usefulTurns(flat, X)), [2, 2, 2, 2, 2, 2]);
  // the cube takes every orientation of the L
  assert.deepEqual(axes.map(usefulTurns(cube, piece(cube, "L"))), [1, 1, 1, 1, 1, 1]);
  // the pieces already there do not count, and every piece turns round every axis; what a turn passes over looks the
  // same or fits nowhere in the empty figure
  const look = (p, r) => { const c = p.worldCells([0, 0, 0], r), mn = [0, 1, 2].map((i) => Math.min(...c.map((x) => x[i]))); return c.map((x) => x.map((v, i) => v - mn[i]).join()).sort().join("|"); };
  for (const goal of GOALS) {
    const g = new Game(LEVEL, goal);
    const free = g.pieces.map((p) => { p.rot = 5; return axes.map(usefulTurns(g, p)); });
    for (const s of hintFromSolution(g).slice(0, 10)) if (!s.piece.isJolly) Object.assign(s.piece, { pos: s.pos, onBoard: true });
    assert.deepEqual(g.pieces.map((p) => axes.map(usefulTurns(g, p))), free);
    for (const p of g.pieces)
      for (let r = 0; r < 24; r++) {
        p.rot = r;
        const turns = usefulTurns(g, p);
        for (const a of axes) {
          const n = turns(a);
          assert.ok(n >= 1 && n <= 3);
          for (let k = 1, q = rotateIndex(r, a); k < n; k++, q = rotateIndex(q, a))
            assert.ok(look(p, q) === look(p, r) || !g.targetCells.some((pos) => g.fits(p, pos, q, new Map())), `${goal.name} ${p.name} ${r} ${a}`);
        }
      }
  }
});

test("a piece on top of others: the shared cells, and the nearest free position", () => {
  const g = new Game(LEVEL, GOALS.find((x) => x.name === "Square8x8"));
  const [O, X] = ["O", "X"].map((n) => g.pieces.find((p) => p.name === n));
  g.placeInFigure(O);
  Object.assign(X, { rot: g.findSpot(X, new Map()).rot, pos: O.pos.slice(), onBoard: true });
  g.emit();
  const shared = g.sharedCells();
  assert.ok(shared.length > 0 && shared.every((s) => s.pieces.includes(O) && s.pieces.includes(X)));
  const from = X.pos, pos = g.freePosition(X);
  const steps = (p) => p.reduce((s, v, i) => s + Math.abs(v - from[i]), 0);
  X.pos = pos;
  g.emit();
  assert.deepEqual(g.sharedCells(), []);
  assert.ok(X.worldCells().every((c) => g.inside(c)) || X.worldCells().every((c) => g.boxDistance(c) >= 1 && c[1] >= 0));
  // no nearer place in the figure
  for (const c of g.targetCells) if (steps(c) < steps(pos)) assert.ok(!g.fits(X, c, X.rot, g.occupancy(X)));
  // a full figure: the place is out of the box
  const full = new Game(LEVEL, GOALS.find((x) => x.name === "Cube4x4x4"));
  apply(full, hintFromSolution(full));
  const L = full.pieces.find((p) => p.name === "L");
  const other = full.pieces.find((p) => p.name === "T");
  L.pos = other.pos.slice();
  L.rot = other.rot;
  full.emit();
  L.pos = full.freePosition(L);
  full.emit();
  assert.deepEqual(full.sharedCells(), []);
});

test("hint places of the solutions that come with the figure: only those with the other pieces placed", async () => {
  const { storedPlaces } = await import("../js/game.js");
  const goal = GOALS.find((x) => x.name === "Square8x8");
  const g = new Game(LEVEL, { ...goal, stored: [goal.solution, null] });
  const steps = hintFromSolution(g), p = steps[0].piece, k = goal.solution[p.name].map(String).sort().join("|");
  assert.deepEqual(storedPlaces(g, p), [k]);
  apply(g, steps.slice(0, 5));
  assert.deepEqual(storedPlaces(g, p), [k], "placed itself, it does not count");
  // another piece somewhere else: that solution is out
  const q = steps[1].piece, wrong = hintCandidates(g, q).find((c) => !c.stored);
  Object.assign(q, { pos: wrong.pos, rot: wrong.rot });
  g.evaluate();
  assert.deepEqual(storedPlaces(g, p), []);
});
