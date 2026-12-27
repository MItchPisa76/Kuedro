// What «Salva» does in build.html (src/save-plan.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { planSave, planText } from "../js/save-plan.js";

const cube = { code: "cube", title: "Cubo", game: true }, brick = { code: "brick", title: "Mattone" }, twin = { code: "brick.2", title: "Gemello" };
const figures = [cube, brick, twin];
const plan = (q) => { const p = planSave({ written: "", typed: false, editing: null, figures, ...q }); return { ...p, from: p.from?.title, alike: p.alike.map((f) => f.title), text: planText(p) }; };
const has = (p, want) => assert.deepEqual(Object.fromEntries(Object.keys(want).map((k) => [k, p[k]])), want);

test("saved by its name the figure chosen stays itself, also with other cubes", () => {
  has(plan({ shape: "brick", written: "Mattone", editing: brick }), { is: "keep", code: "brick", title: "Mattone", alike: ["Gemello"] });
  has(plan({ shape: "tower", written: "Mattone", editing: brick }), { is: "change", code: "tower", title: "Mattone", from: "Mattone", alike: [], text: "«Salva» cambia la forma di «Mattone»." });
  has(plan({ shape: "tower", editing: twin }), { is: "change", code: "tower", title: "Gemello" });
  // the shape of another: a clone of it, told
  const p = plan({ shape: "cube", written: "Mattone", editing: brick });
  has(p, { is: "change", code: "cube.2", alike: ["Cubo"] });
  assert.match(p.text, /Questa forma c'è già: «Cubo».*clone/);
  // back to the shape it shares with its clone
  has(plan({ shape: "brick", written: "Gemello", editing: { code: "tower", title: "Gemello" }, figures: [brick, { code: "tower", title: "Gemello" }] }), { is: "change", code: "brick.2" });
});

test("another name makes a new figure, a clone if the cubes are the same", () => {
  has(plan({ shape: "tower", written: "Torre", typed: true, editing: brick }), { is: "new", code: "tower", title: "Torre", text: "«Salva» crea una figura nuova, «Torre»: «Mattone» resta com'è." });
  has(plan({ shape: "brick", written: "Terzo", typed: true, editing: brick }), { is: "new", code: "brick.3", title: "Terzo", alike: ["Mattone", "Gemello"] });
  has(plan({ shape: "tower", written: "Gemello", typed: true, editing: brick }), { is: "new", title: "Gemello (2)" });
});

test("a figure of the game never changes", () => {
  has(plan({ shape: "cube", written: "Cubo", editing: cube }), { is: "keep", code: "cube", text: "" });
  has(plan({ shape: "tower", written: "Cubo", editing: cube }), { is: "copy", code: "tower", title: "Cubo (2)", text: "«Cubo» è una figura del gioco e resta com'è: «Salva» crea la copia «Cubo (2)»." });
  has(plan({ shape: "cube", written: "Mio cubo", typed: true, editing: cube }), { is: "new", code: "cube.2", title: "Mio cubo" });
});

test("with nothing chosen a shape there is already is that figure, unless it is given another name", () => {
  has(plan({ shape: "tower" }), { is: "new", code: "tower", title: "Figura 1", text: "" });
  has(plan({ shape: "brick" }), { is: "keep", code: "brick", title: "Mattone" });
  has(plan({ shape: "brick", written: "Gemello", typed: true }), { is: "keep", code: "brick.2" });
  has(plan({ shape: "brick", written: "Altro", typed: true }), { is: "new", code: "brick.3", from: undefined });
});
