// «Livello» and «Autore» of a figure in build.html: kept on the server (table goalsNT, SQLServer goals-nt.js), for the
// figures saved there.
import { $ } from "./dom.js";
import { changeGoal, figureGoal, type GoalInfo } from "./shared-figures.js";

/** What the boxes need of the page. */
export interface GoalPage {
  /** The code of the figure, or "" while it is not a whole one that can be made. */
  code: () => string;
  say: (text: string) => void;
}
const NOT_THERE = "Si sceglie dopo aver salvato la figura sul server";

/** Makes the boxes work. show: the figure may be another; reload: it may be on the server now. */
export function createGoalBoxes(page: GoalPage): { show: () => void; reload: () => void } {
  const level = $<HTMLInputElement>("level"), author = $<HTMLInputElement>("author");
  const hints = new Map([level, author].map((box) => [box, box.title]));
  let shown = "", goal: GoalInfo | null = null; // of the figure `shown`; null: not on the server
  function draw() {
    level.value = goal ? String(goal.level ?? "") : "";
    author.value = goal?.author ?? "";
    for (const [box, hint] of hints) {
      box.disabled = !goal;
      box.title = goal ? hint : NOT_THERE;
    }
  }
  async function load() {
    const code = shown;
    if (!code) return;
    const found = await figureGoal(code);
    if (code !== shown) return;
    goal = found;
    draw();
  }
  async function change(wanted: Partial<Pick<GoalInfo, "level" | "author">>, done: (now: GoalInfo) => string) {
    const code = shown, now = await changeGoal(code, wanted);
    if (code !== shown) return;
    if (now) goal = now;
    draw();
    page.say(now ? done(now) : "Il server non risponde: non è cambiato niente.");
  }
  level.addEventListener("change", () => {
    const wanted = level.valueAsNumber;
    if (level.checkValidity() && Number.isInteger(wanted)) void change({ level: wanted }, (now) => `Livello ${now.level} salvato.`);
    else { page.say("Il livello è un numero intero da 0 a 9999."); draw(); }
  });
  author.addEventListener("change", () => void change({ author: author.value }, (now) => (now.author ? `Autore «${now.author}» salvato.` : "Autore tolto.")));
  return {
    show() {
      if (page.code() === shown) return;
      shown = page.code();
      goal = null;
      draw();
      void load();
    },
    reload: () => void load(),
  };
}
