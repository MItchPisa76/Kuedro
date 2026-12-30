// «Le soluzioni per forma del jolly» of the page /stats: a bar for each shape the jolly has in the solutions of a figure and, for the
// one chosen, its solutions in 3D one after the other. The numbers and the solutions come from jolly-solutions.ts.
import { $ } from "./dom.js?v=509fae3741";
import { createFigureView, whyMissing } from "./figure-view.js?v=509fae3741";
import { OTHERS } from "./jolly-shapes.js?v=509fae3741";
import { loadCounts, loadSolutions } from "./jolly-solutions.js?v=509fae3741";
import { LEVEL } from "./level-data.js?v=509fae3741";
import { pieceCss } from "./placed-pieces.js?v=509fae3741";
import { TWINS } from "./solution-tally.js?v=509fae3741";
const number = (n) => n.toLocaleString("it-IT", { useGrouping: "always" });
const percent = (share) => (share < 0.001 ? "< 0,1%" : (share * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + "%");
const some = (n) => `${number(n)} ${n === 1 ? "soluzione" : "soluzioni"}`;
/** As in /build: the flat ones by the letter of the piece they look like. */
export const shapeName = (name) => name.replace(/^M/, "");
/** Cubes seen from above a corner, as an SVG picture. */
function drawShape(cells) {
    const W = 0.87, at = ([x, y, z]) => [(x - z) * W, (x + z) / 2 - y];
    const face = (tone, x, y, ...corners) => `<path style="fill:color-mix(in srgb, ${pieceCss("J")} ${tone}%, #3a3226)" d="M${corners.map(([a, b]) => `${(x + a).toFixed(2)} ${(y + b).toFixed(2)}`).join("L")}z"/>`;
    const cubes = [...cells].sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]).map((c) => {
        const [x, y] = at(c);
        return face(100, x, y, [0, -1], [W, -0.5], [0, 0], [-W, -0.5]) + face(82, x, y, [-W, -0.5], [0, 0], [0, 1], [-W, 0.5]) + face(64, x, y, [W, -0.5], [0, 0], [0, 1], [W, 0.5]);
    });
    const xs = cells.map((c) => at(c)[0]), ys = cells.map((c) => at(c)[1]), left = Math.min(...xs) - W, top = Math.min(...ys) - 1;
    return `<svg viewBox="${left - 0.1} ${top - 0.1} ${Math.max(...xs) + W - left + 0.2} ${Math.max(...ys) + 1 - top + 0.2}" aria-hidden="true">${cubes.join("")}</svg>`;
}
const SHAPES = [...LEVEL.jollyForms ?? [], ...OTHERS];
const pictures = new Map(SHAPES.map((f) => [f.name, drawShape(f.cells)]));
/** What the bars and the pictures do not say. finished: whether the search is. */
export function countsText({ shapes, total }, finished) {
    const twins = shapes.map((s) => shapeName(s.name)).filter((name) => TWINS.includes(name)).sort();
    return [
        total ? `Il jolly prende ${shapes.length === 1 ? "1 forma" : `${shapes.length} forme`} in ${some(total)}${finished ? "" : " trovate finora"}.` : finished ? "Nessuna soluzione con una forma del jolly." : "Ancora nessuna soluzione con una forma del jolly.",
        twins.length ? `Con ${twins.join(", ")} il jolly è uguale a un altro pezzo: qui sono contati anche i doppioni.` : "",
    ].filter(Boolean).join(" ");
}
const sumOf = (shapes) => shapes.reduce((n, s) => n + s.count, 0);
/** The solutions the jolly of the game cannot make: the 5 cubes left have a shape it has not. */
export const othersText = ({ others, total }) => {
    const n = sumOf(others);
    return `${some(n)} (${percent(n / (n + total))} di quelle trovate) in cui i 5 cubi rimasti hanno una forma che il jolly del gioco non ha. Sono salvate con il nome della forma, non si giocano e non contano nei numeri qui sopra.`;
};
/** The solutions without the name of a shape (jollyId): "" if none was found at all. */
export const unnamedText = ({ others, total, unnamed }) => unnamed ? `⚠ ${some(unnamed)} senza forma del jolly nel database (jollyId vuoto), fuori da questi conti. Il server la scrive da solo quando riparte aggiornato.`
    : total || others.length ? "✓ Ogni soluzione salvata ha la forma del suo jolly." : "";
export function createJollyBox() {
    const note = $("jollyNote"), list = $("jollyShapes"), never = $("jollyNever"), others = $("jollyOthers"), unnamed = $("jollyUnnamed"), alone = $("jollyAlone"), caption = $("jollyCaption"), steps = $("jollySteps");
    const before = $("jollyBefore"), after = $("jollyAfter");
    let view = null, drawn = ""; // made for the first shape chosen: two pictures in 3D would slow the opening of the page
    let itsView = null, itsShape = ""; // the jolly alone
    let goal = "", shape = "waiting", finished = false, counts = null;
    let chosen = "", nth = 0, solutions = [], state = "";
    let turn = 0; // changes with the figure and with the shape chosen: the answers to questions of before are dropped
    function say(head, text) {
        const b = document.createElement("b");
        b.textContent = head;
        caption.replaceChildren(b, text);
    }
    /** Pieces of a solution in the picture; null: the whole figure. */
    function show(pieces) {
        if (typeof shape === "string")
            return;
        view ??= createFigureView($("jollyView"), $("jollyMissing"));
        if (drawn !== shape.code)
            view.open(shape.cells);
        drawn = shape.code;
        view.show(pieces, 1);
    }
    /** The jolly chosen alone, in a picture of its own to turn as one likes; it stays as it was turned from a solution to the next. */
    function showAlone() {
        const cells = SHAPES.find((f) => f.name === chosen)?.cells;
        alone.hidden = !cells;
        if (!cells || itsShape === chosen)
            return;
        itsShape = chosen;
        const low = [0, 1, 2].map((axis) => Math.min(...cells.map((c) => c[axis]))), from0 = cells.map((c) => c.map((v, axis) => v - low[axis]));
        itsView ??= createFigureView($("jollyAloneView"), $("jollyAloneMissing"));
        itsView.open(from0);
        itsView.show([{ name: "J", cells: from0 }]);
    }
    /** Over the picture, why there is none. */
    function tellMissing() {
        const why = whyMissing(shape);
        if (view)
            view.tell(why);
        else
            $("jollyMissing").textContent = why || (!counts ? "Conto le soluzioni…" : counts.shapes.length || counts.others.length ? "Scegli una forma: qui si vedono le soluzioni che la usano." : "Nessuna soluzione da mostrare.");
    }
    const countOf = (name) => [...counts?.shapes ?? [], ...counts?.others ?? []].find((s) => s.name === name)?.count ?? 0;
    /** A bar for each shape, a button. */
    function drawBars(into, shapes) {
        const most = shapes[0]?.count ?? 1, all = sumOf(shapes);
        into.replaceChildren(...shapes.map(({ name, count }) => {
            const row = document.createElement("button"), bar = document.createElement("i"), title = document.createElement("b"), value = document.createElement("span"), track = document.createElement("span");
            row.dataset.shape = name;
            row.innerHTML = pictures.get(name);
            title.textContent = shapeName(name);
            bar.style.width = `${count / most * 100}%`;
            track.append(bar);
            value.textContent = `${number(count)} · ${percent(count / all)}`;
            row.append(title, track, value);
            row.onclick = () => choose(name === chosen ? "" : name);
            return row;
        }));
    }
    function drawList() {
        drawBars(list, counts?.shapes ?? []);
        drawBars(others, counts?.others ?? []);
        $("jollyOthersBox").hidden = !counts?.others.length;
        $("jollyOthersNote").textContent = counts?.others.length ? othersText(counts) : "";
        unnamed.textContent = counts ? unnamedText(counts) : "";
        unnamed.classList.toggle("warning", !!counts?.unnamed);
        const unused = counts?.shapes.length ? counts.never : [];
        never.replaceChildren(...(unused.length ? [finished ? "Mai usate:" : "Non ancora viste:"] : []), ...unused.map((name) => {
            const one = document.createElement("span");
            one.innerHTML = pictures.get(name);
            one.append(shapeName(name));
            return one;
        }));
        markChosen();
    }
    function markChosen() {
        showAlone();
        for (const row of [...list.children, ...others.children])
            row.setAttribute("aria-pressed", String(row.dataset.shape === chosen));
    }
    function draw() {
        steps.hidden = !chosen;
        if (!chosen) {
            const hint = !!view && !!(counts?.shapes.length || counts?.others.length);
            if (view)
                show(null);
            tellMissing();
            say(hint ? "Scegli una forma" : "", hint ? "Qui si vedono le soluzioni che la usano." : "");
            return;
        }
        const total = countOf(chosen), solution = solutions[nth];
        // while the next one is asked the one before stays
        const pieces = (solution ?? solutions[nth - 1])?.pieces ?? null;
        show(pieces);
        tellMissing();
        before.disabled = !nth;
        after.disabled = !solution || nth + 1 >= total;
        say(`Jolly a forma di ${shapeName(chosen)}`, solution ? `Soluzione ${number(nth + 1)} di ${number(total)}. Il jolly è pieno, gli altri pezzi in trasparenza; nell'altro riquadro è da solo. Si girano trascinando.`
            : state === "asking" ? "Chiedo le soluzioni al server…" : state === "failed" ? "Il server non ha dato le soluzioni: scegli di nuovo la forma per riprovare."
                : typeof shape === "string" ? "" : "Queste soluzioni non sono più nel database: premi «Aggiorna».");
    }
    /** Asks the solutions after the ones known, when the one to show is not there. */
    async function fill() {
        if (!chosen || solutions[nth] || state === "asking" || typeof shape === "string")
            return draw();
        const mine = turn;
        state = "asking";
        draw();
        const more = await loadSolutions(goal, chosen, solutions.at(-1)?.id ?? 0, shape).catch(() => null);
        if (mine !== turn)
            return;
        state = more ? "" : "failed";
        solutions.push(...more ?? []);
        draw();
    }
    function choose(name) {
        turn++;
        chosen = name;
        nth = 0;
        solutions = [];
        state = "";
        markChosen();
        void fill();
    }
    before.onclick = () => { nth--; draw(); };
    after.onclick = () => { nth++; void fill(); };
    $("jollyWhole").onclick = () => choose("");
    return {
        /** The figure of a search; its solutions are counted by `count`. */
        open(name, itsShape, isFinished) {
            const same = name === goal;
            finished = isFinished;
            if (!same) {
                goal = name;
                counts = null;
                note.textContent = "Conto le soluzioni di ogni forma: può volerci un po'…";
                drawList();
            }
            shape = itsShape;
            if (same)
                void fill();
            else
                choose("");
        },
        /** Counts them, again if they were. */
        async count() {
            const mine = goal;
            const answer = await loadCounts(goal).catch(() => null);
            if (mine !== goal)
                return;
            if (!answer) {
                note.textContent = "Il server non ha contato le soluzioni per forma. Riprova con «Aggiorna».";
                return;
            }
            counts = answer;
            note.textContent = countsText(answer, finished);
            drawList();
            if (chosen && !countOf(chosen))
                choose("");
            else
                draw();
        },
    };
}
