// «Livello» and «Autore» of a figure in build.html: kept on the server (table goalsNT, SQLServer goals-nt.js), for the
// figures saved there.
import { $ } from "./dom.js?v=214bbc0de8";
import { changeGoal, figureGoal } from "./shared-figures.js?v=214bbc0de8";
const NOT_THERE = "Si sceglie dopo aver salvato la figura sul server";
/** Makes the boxes work. show: the figure may be another; reload: it may be on the server now. */
export function createGoalBoxes(page) {
    const level = $("level"), author = $("author");
    const hints = new Map([level, author].map((box) => [box, box.title]));
    let shown = "", goal = null; // of the figure `shown`; null: not on the server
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
        if (!code)
            return;
        const found = await figureGoal(code);
        if (code !== shown)
            return;
        goal = found;
        draw();
    }
    async function change(wanted, done) {
        const code = shown, now = await changeGoal(code, wanted);
        if (code !== shown)
            return;
        if (now)
            goal = now;
        draw();
        page.say(now ? done(now) : "Il server non risponde: non è cambiato niente.");
    }
    level.addEventListener("change", () => {
        const wanted = level.valueAsNumber;
        if (level.checkValidity() && Number.isInteger(wanted))
            void change({ level: wanted }, (now) => `Livello ${now.level} salvato.`);
        else {
            page.say("Il livello è un numero intero da 0 a 9999.");
            draw();
        }
    });
    author.addEventListener("change", () => void change({ author: author.value }, (now) => (now.author ? `Autore «${now.author}» salvato.` : "Autore tolto.")));
    return {
        show() {
            if (page.code() === shown)
                return;
            shown = page.code();
            goal = null;
            draw();
            void load();
        },
        reload: () => void load(),
    };
}
