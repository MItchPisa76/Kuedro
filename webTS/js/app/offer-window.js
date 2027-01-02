// The window of the offers (#offer): a title, a few words and some choices, one of which is always to leave it.
import { $ } from "../dom.js?v=3920629638";
const dialog = $("offer");
/** The game waits while it is open (menuOpen in keyboard.ts). */
export const offerOpen = () => dialog.open;
/** The note under the field: what is wrong with what was written. */
export const offerNote = (text) => { const note = dialog.querySelector(".offer__note"); if (note)
    note.textContent = text; };
export const offerInput = () => dialog.querySelector("input")?.value ?? "";
const make = (tag, props) => {
    const el = document.createElement(tag);
    Object.assign(el, props);
    return el;
};
/** Shows it; the id of the choice made, "" when closed with Esc. */
export function showOffer({ title, text, label, picture, input, choices }) {
    return new Promise((done) => {
        const body = make("form", { className: "about__body" }), buttons = make("div", { className: "offer__buttons" });
        if (label)
            body.append(make("small", { className: "offer__label", textContent: label }));
        body.append(make("h2", { id: "offerTitle", textContent: title }));
        if (picture)
            body.append(make("img", { src: picture, alt: "" }));
        if (text)
            body.append(make("p", { textContent: text }));
        if (input) {
            const field = make("input", { type: "text", maxLength: 40, autocomplete: "off", spellcheck: false });
            field.setAttribute("aria-label", input.label);
            const note = make("p", { className: "offer__note" });
            note.setAttribute("role", "status");
            body.append(field, note);
        }
        const pick = async (c) => { if (!(await c.stays?.()))
            dialog.close(c.id); };
        for (const c of choices) {
            const b = c.link ? make("a", { href: c.link, target: "_blank", rel: "noopener", className: "btn", textContent: c.text }) : make("button", { type: "button", className: "btn", textContent: c.text });
            b.dataset.choice = c.id;
            b.addEventListener("click", () => pick(c));
            buttons.append(b);
        }
        body.addEventListener("submit", (e) => { e.preventDefault(); pick(choices[0]); });
        body.append(buttons);
        dialog.replaceChildren(body);
        dialog.returnValue = "";
        dialog.addEventListener("close", () => done(dialog.returnValue), { once: true });
        dialog.showModal();
    });
}
dialog.addEventListener("keydown", (e) => e.stopPropagation()); // not keys for the game
