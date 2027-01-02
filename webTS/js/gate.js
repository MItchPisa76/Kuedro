// The door of the pages that change or show what is on the server: /build, /db, /stats, /admin and /viewer (not where it is embedded). `await requireLogin()` before the
// rest of the page: it goes on at once if one may come in, otherwise it covers the page and waits for the login. What the
// server knows is in auth.ts, the buttons in login-buttons.ts, the looks in css/auth.css.
// The elements with data-account say who is in, with «Esci».
import { checkAccess, enter, leave } from "./auth.js?v=8d0ab6bdea";
import { gameHome } from "./old-address.js?v=8d0ab6bdea";
import { facebookButton, googleButton } from "./login-buttons.js?v=8d0ab6bdea";
function el(tag, className = "", ...content) {
    const e = document.createElement(tag);
    if (className)
        e.className = className;
    e.append(...content);
    return e;
}
const WRONG = {
    empty: "è vuoto", encoding: "è salvato in UTF-16: salvalo in UTF-8", quotes: 'ha delle virgolette curve: usa quelle dritte (")', extraComma: "ha una virgola di troppo",
    missingComma: "manca una virgola", notJson: "non è un JSON valido",
};
/** What to put right in the server's file, for who set it up. */
function problemText({ why, line, field, code }) {
    const what = why === "missing" ? (field === "admins" ? "manca l'elenco «admins» con gli indirizzi che possono entrare" : `manca «${field}»`)
        : why === "unreadable" ? `il server non riesce a leggerlo (${code})` : WRONG[why] ?? "c'è un errore";
    return `Da correggere in data/auth.json, sul server: ${what}${line ? `, riga ${line}` : ""}. Poi ricarica la pagina.`;
}
export async function requireLogin() {
    let access = await checkAccess();
    if (access.state === "silent" || access.state === "out")
        access = await ask(access);
    showAccount(access);
}
/** The door, shut until one is in (or the server says there is no login). */
function ask(first) {
    return new Promise((open) => {
        const box = el("div", "gate__box"), back = el("a", "", "← Al gioco"), note = el("p", "gate__note"), door = el("div", "gate", box);
        door.id = "gate";
        door.setAttribute("role", "dialog");
        door.setAttribute("aria-modal", "true");
        door.setAttribute("aria-label", "Accesso");
        note.setAttribute("role", "status");
        back.href = gameUrl();
        // what is under the door is not for the keyboard either
        const under = [...document.body.children].filter((e) => e instanceof HTMLElement && !e.inert);
        for (const e of under)
            e.inert = true;
        document.body.append(door);
        const show = (access) => {
            if (access.state === "open" || access.state === "in") {
                for (const e of under)
                    e.inert = false;
                door.remove();
                open(access);
                return;
            }
            note.textContent = "";
            box.replaceChildren(el("h1", "", "KUEDRO"), ...(access.state === "silent" ? silent() : buttons(access)), note, back);
        };
        const silent = () => {
            const again = el("button", "gate__button", "Riprova");
            again.onclick = async () => { again.disabled = true; note.textContent = "Chiedo al server…"; show(await checkAccess()); };
            return [el("p", "", "Il server non risponde: non posso controllare chi può entrare in questa pagina."), again];
        };
        const buttons = ({ google, facebook, problem }) => {
            if (!google && !facebook)
                return [el("p", "", problem ? problemText(problem) : "L'accesso non è impostato bene sul server: controlla data/auth.json.")];
            const failed = (who) => { note.textContent = `Il bottone di ${who} non si carica: controlla la rete o un blocco della pubblicità, poi ricarica la pagina.`; };
            const out = [el("p", "", "Questa pagina è riservata. Entra per continuare.")];
            if (problem)
                out.push(el("p", "gate__note", problemText(problem)));
            // nothing is asked of Google or Facebook, that may then use their cookies, before one chooses them
            const choose = (who, className, load) => {
                const button = el("button", "gate__button " + className, "Usa " + who);
                button.onclick = () => {
                    button.disabled = true;
                    note.textContent = "";
                    load(button).catch(() => { button.disabled = false; failed(who); });
                };
                return button;
            };
            if (google) {
                const at = el("div", "gate__google"), button = choose("Google", "gate__button--google", () => googleButton(at, google, (credential) => void send("google", credential)).then(() => button.replaceWith(at)));
                out.push(button);
            }
            if (facebook)
                out.push(choose("Facebook", "gate__button--facebook", async (button) => {
                    await facebookButton(button, facebook, (given) => { if (given)
                        void send("facebook", given);
                    else
                        note.textContent = "Accesso annullato."; });
                    button.textContent = "Accedi con Facebook";
                }));
            const privacy = el("a", "", "Privacy e cookie");
            privacy.href = new URL("../privacy.html", import.meta.url).href;
            out.push(el("p", "gate__small", "Google e Facebook si caricano solo se li scegli, e possono usare cookie propri. ", privacy));
            return out;
        };
        const send = async (via, given) => {
            note.textContent = "Controllo…";
            const answer = await enter(via, given);
            if (answer.ok)
                show({ state: "in", person: answer.person });
            else if (answer.why === "notAllowed")
                note.textContent = answer.email ? `${answer.email} non è tra gli indirizzi che possono entrare.` : "Questo account non dice il suo indirizzo email: serve per sapere se può entrare.";
            else
                note.textContent = answer.why === "invalid" ? "L'accesso non è riuscito: riprova." : "Il server non è riuscito a controllare: riprova tra poco.";
        };
        show(first);
    });
}
/** The game with no parameters: the link the page has, or the game this page is made of (/admin). */
const gameUrl = () => document.querySelector('header a[href$="/web/"], a#toGame, header a[href="index.html"]')?.href ?? gameHome();
function showAccount(access) {
    for (const at of document.querySelectorAll("[data-account]")) {
        if (access.state === "in") {
            const { person } = access, who = el("span", "account__who", person ? `👤 ${person.email}` : "👤 Server spento"), out = el("button", "account__out", "Esci");
            if (person)
                who.title = `Accesso fatto con ${person.via === "google" ? "Google" : "Facebook"}: ${person.name || person.email}`;
            out.onclick = () => { leave(); location.reload(); };
            at.replaceChildren(who, out);
        }
        else if (access.state === "open" && !access.configured)
            at.textContent = "🔓 Aperta a tutti: login non attivo";
    }
}
