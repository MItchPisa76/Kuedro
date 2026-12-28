// The About window: what the game is and who made it. The Kuedro logo at the top left opens it, and «About» in ⚙.
// It is a modal <dialog>: what was open under it (a menu, the game) stays as it was. To change what it says: `CONTENT`.
import { $ } from "../dom.js";
import { msg, t } from "./language.js";

type Line = string | { text: string; href: string };
interface Part { title?: string; lines: Line[][] }

const CONTENT: Part[] = [
  { lines: [
    [msg("Con gli stessi tredici pezzi di legno si compongono un quadrato, un cubo, una piramide e tante altre figure.")],
    [msg("Dodici pezzi hanno una forma fissa. Il tredicesimo è il jolly, e la forma la scegli tu.")],
  ] },
  { title: msg("Chi l'ha fatto"), lines: [
    [msg("Il gioco in legno è un'idea di Giorgio Giorgi. La sua storia è su "), { text: "kuedro.it", href: "https://www.kuedro.it/" }, "."],
    [msg("La versione digitale è di MItch, con il codice scritto insieme a Claude.")],
  ] },
];

const dialog = $<HTMLDialogElement>("about");
/** The game waits while it is read: no keys, no cat (menuOpen in keyboard.ts). */
export const aboutOpen = () => dialog.open;

function link({ text, href }: Exclude<Line, string>) {
  const a = document.createElement("a");
  Object.assign(a, { textContent: text, href, target: "_blank", rel: "noopener" });
  return a;
}
function withText(tag: "h3" | "p", ...content: (string | Node)[]) {
  const el = document.createElement(tag);
  el.append(...content);
  return el;
}
$("aboutText").append(...CONTENT.flatMap(({ title, lines }) => [
  ...(title ? [withText("h3", t(title))] : []),
  ...lines.map((line) => withText("p", ...line.map((part) => (typeof part === "string" ? t(part) : link(part))))),
]));
$("aboutVersion").textContent = $("version").textContent;

for (const id of ["aboutBtn", "aboutSettings"]) $(id).addEventListener("click", () => dialog.showModal());
$("aboutClose").addEventListener("click", () => dialog.close());
// a click outside: on the backdrop, which is the dialog itself (its content fills it)
dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
// the keys are for the dialog (Esc closes it), not for the game or the menu under it
dialog.addEventListener("keydown", (e) => e.stopPropagation());
