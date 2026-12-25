// The tags in build.html: the figure's own (a tap gives or takes one), new ones, and tags thrown away for all.
import { $ } from "./dom.js";
import { TAG_MAX, cleanTag, createTag, firstTag, giveTags, isBaseTag, keptTags, loadTags, removeTag, tagsOfCode, type TagBook } from "./tags.js";
import type { Goal } from "./game.js";

/** What the panel needs of the page. */
export interface TagsPage {
  /** The code of the figure, or "" while it is not a whole one that can be made. */
  code: () => string;
  /** The game's figure with this shape, if any. */
  goal: () => Goal | null;
  /** Keeps the figure, if it is a new one: tags go to figures that are in the menu. */
  keep: () => void;
  say: (text: string) => void;
}

const NO_SERVER = "Il server non risponde: i tag non sono cambiati.";

/** Fills the panel «TAG»; the function returned draws it again when the figure changes. */
export function createTagsPanel(page: TagsPage): () => void {
  const box = $("tags"), name = $<HTMLInputElement>("tagName"), add = $<HTMLButtonElement>("tagAdd");
  name.maxLength = TAG_MAX;
  let book: TagBook = keptTags();
  let ready = false; // the server answered, and is not busy with a change

  const mine = () => tagsOfCode(book, page.code(), page.goal());
  /** One change at a time: the next one starts from the server's answer. */
  async function change(work: Promise<TagBook | null>, done: string): Promise<boolean> {
    ready = false;
    draw();
    const answer = await work;
    ready = true;
    if (answer) book = answer;
    draw();
    page.say(answer ? done : NO_SERVER);
    return !!answer;
  }
  function toggle(tag: string) {
    const now = mine(), next = now.includes(tag) ? now.filter((t) => t !== tag) : [...now, tag];
    if (!next.length && tag === firstTag(page.goal())) { page.say(`Una figura ha almeno un tag: prima dalle un altro tag, poi togli «${tag}».`); return; }
    page.keep();
    void change(giveTags(page.code(), next), now.includes(tag) ? `Tag «${tag}» tolto dalla figura.` : `Tag «${tag}» dato alla figura.`);
  }
  async function create() {
    const tag = cleanTag(name.value);
    if (!tag) { page.say("Scrivi il nome del tag."); return; }
    const code = page.code();
    if (!(await change(createTag(tag), `Tag «${tag}» creato.`))) return;
    name.value = "";
    // the server's own spelling, when it was there already
    const made = book.tags.find((t) => t.toLowerCase() === tag.toLowerCase());
    if (made && code && code === page.code() && !mine().includes(made)) toggle(made);
  }
  function remove(tag: string) {
    const n = Object.values(book.figures).filter((tags) => tags.includes(tag)).length;
    if (!confirm(`Eliminare il tag «${tag}» per tutti?${n ? ` Lo ${n === 1 ? "ha 1 figura" : `hanno ${n} figure`}.` : ""}`)) return;
    void change(removeTag(tag), `Tag «${tag}» eliminato.`);
  }

  function draw() {
    const code = page.code(), on = code ? mine() : [];
    box.replaceChildren(...book.tags.map((tag) => {
      const chip = document.createElement("span");
      chip.className = "tag";
      const give = document.createElement("button");
      give.className = "chip" + (on.includes(tag) ? " sel" : "");
      give.textContent = tag;
      give.disabled = !ready || !code;
      give.setAttribute("aria-pressed", String(on.includes(tag)));
      give.title = code ? "Dà questo tag alla figura, o glielo toglie" : "I tag si danno a una figura di 64 cubi";
      give.addEventListener("click", () => toggle(tag));
      chip.append(give);
      if (!isBaseTag(tag)) {
        const away = document.createElement("button");
        away.className = "chip tag__away";
        away.textContent = "✕";
        away.disabled = !ready;
        away.title = `Elimina il tag «${tag}» da tutte le figure`;
        away.setAttribute("aria-label", away.title);
        away.addEventListener("click", () => remove(tag));
        chip.append(away);
      }
      return chip;
    }));
    add.disabled = !ready;
  }

  add.addEventListener("click", () => void create());
  name.addEventListener("keydown", (e) => { if (e.key === "Enter" && ready) void create(); });
  void loadTags().then((answer) => {
    if (answer) { book = answer; ready = true; }
    $("tagsOff").hidden = !!answer;
    draw();
  });
  draw();
  return draw;
}
