// The level of a figure in build.html: kept on the server (table goalsNT, SQLServer goals-nt.js), for the figures saved there.
import { $ } from "./dom.js";
import { figureLevel, setFigureLevel } from "./shared-figures.js";

/** What the box needs of the page. */
export interface LevelPage {
  /** The code of the figure, or "" while it is not a whole one that can be made. */
  code: () => string;
  say: (text: string) => void;
}
const HINT = "Il posto della figura tra i livelli, uguale per tutti", NOT_THERE = "Il livello si sceglie dopo aver salvato la figura sul server";

/** Makes the box «Livello» work. show: the figure may be another; reload: it may be on the server now. */
export function createLevelBox(page: LevelPage): { show: () => void; reload: () => void } {
  const box = $<HTMLInputElement>("level");
  let shown = "", level: number | null = null; // of the figure `shown`; null: not on the server
  function draw() {
    box.value = level === null ? "" : String(level);
    box.disabled = level === null;
    $("levelBox").title = level === null ? NOT_THERE : HINT;
  }
  async function load() {
    const code = shown;
    if (!code) return;
    const found = await figureLevel(code);
    if (code !== shown) return;
    level = found;
    draw();
  }
  async function change() {
    const code = shown, wanted = box.valueAsNumber;
    if (!box.checkValidity() || !Number.isInteger(wanted)) { page.say("Il livello è un numero intero da 0 a 9999."); draw(); return; }
    const got = await setFigureLevel(code, wanted);
    if (code !== shown) return;
    if (got !== null) level = got;
    draw();
    page.say(got === null ? "Il server non risponde: il livello non è cambiato." : `Livello ${got} salvato.`);
  }
  box.addEventListener("change", () => void change());
  return {
    show() {
      if (page.code() === shown) return;
      shown = page.code();
      level = null;
      draw();
      void load();
    },
    reload: () => void load(),
  };
}
