import { HOME, PRINTS_PER_SIDE, PRINT_TEXT_MAX, SIDES, SIDE_NAMES, ZOOM, cleanPlace, decodePrint, encodePrint, newPrint, printedSide, printsOn, } from "./code.js?v=c40791fb63";
import { sideButtons } from "./box.js?v=c40791fb63";
import { addPrintImage, sendPrintImage } from "./images.js?v=c40791fb63";
import { picture } from "./picture.js?v=c40791fb63";
const LONG = 132; // the longer side of a view, in CSS pixels
const WOOD = "#e2c08d", LINE = "rgba(90, 60, 20, 0.35)", INK = "#6b3f10";
const WHEEL = 0.0012, KEY_STEP = 2;
/** Where the second and the third picture of a side begin: small, in two corners. */
const NEXT_PLACES = [HOME, { x: 25, y: -25, zoom: 45, turn: 0 }, { x: -25, y: -25, zoom: 45, turn: 0 }];
const KINDS = { logo: "Logo Kuedro", text: "Testo", image: "Immagine" };
function make(tag, props = {}, ...inside) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...inside);
    return e;
}
/** host: the element it fills (css/print.css). changed: other pictures than before; moved: the same ones, elsewhere. */
export function createPrintEditor(host, { changed, moved }) {
    const sides = make("span", { id: "printSides" }), cards = make("div", { id: "printPads", hidden: true });
    host.append(sides, cards);
    let prints = [], cells = [];
    const made = new Map();
    const away = new Map(); // those of the sides turned off, should they be turned on again
    /** What was chosen for a picture whose text or image is not there yet. */
    const meant = new WeakMap();
    const kindOf = (p) => (p.image ? "image" : p.text ? "text" : meant.get(p) ?? "logo");
    const mark = sideButtons(sides, { button: "chip", on: "sel" }, (side) => {
        const there = printsOn(prints, side);
        if (there.length) {
            away.set(side, there);
            prints = prints.filter((p) => p.side !== side);
        }
        else
            prints.push(...(away.get(side) ?? [newPrint(side)]));
        changed();
    });
    function createCard(side) {
        const { label } = SIDES[side];
        let chosen = 0, drawings = 0;
        const mine = () => printsOn(prints, side);
        const now = () => mine()[Math.min(chosen, mine().length - 1)];
        const canvas = make("canvas", { tabIndex: 0, title: "Trascina per spostare, rotella per ingrandire; due dita per ingrandire e girare" });
        canvas.setAttribute("role", "group");
        canvas.setAttribute("aria-label", `${label}: trascina il disegno, o spostalo con le frecce`);
        const value = make("output"), tabs = make("div", { className: "pad__tabs" });
        const button = (act, text, title, click) => {
            const b = make("button", { textContent: text, title });
            b.dataset.act = act;
            b.addEventListener("click", click);
            return b;
        };
        // which picture
        const choose = (i) => { chosen = i; void show(); };
        const picks = NEXT_PLACES.map((_, i) => button("pick", String(i + 1), `Disegno ${i + 1} di questa faccia`, () => choose(i)));
        const add = button("add", "＋", `Un altro disegno su questa faccia, fino a ${PRINTS_PER_SIDE}`, () => {
            chosen = mine().length;
            prints.push(newPrint(side, { place: NEXT_PLACES[chosen] }));
            changed();
        });
        const remove = button("remove", "✕", "Toglie questo disegno", () => {
            const gone = now();
            prints = prints.filter((p) => p !== gone);
            chosen = Math.max(0, chosen - 1);
            changed();
        });
        tabs.append(...picks, add, remove);
        // what it is
        const what = make("select", {}, ...Object.entries(KINDS).map(([kind, name]) => new Option(name, kind)));
        what.setAttribute("aria-label", `${label}: che cosa si stampa`);
        const text = make("input", { type: "text", placeholder: "Testo da stampare", maxLength: PRINT_TEXT_MAX, autocomplete: "off" });
        text.setAttribute("aria-label", `${label}: testo da stampare`);
        const file = make("input", { type: "file", accept: "image/*", hidden: true });
        const upload = button("upload", "Carica immagine…", "Un'immagine PNG, JPG o simile: lo sfondo trasparente resta trasparente", () => file.click());
        const trouble = make("small", { hidden: true });
        const tell = (words) => { trouble.textContent = words; trouble.hidden = false; };
        what.addEventListener("change", () => {
            const p = now(), kind = what.value;
            Object.assign(p, { text: "", image: "" });
            trouble.hidden = true;
            meant.set(p, kind);
            changed();
            if (kind === "text")
                text.focus();
            if (kind === "image")
                file.click();
        });
        text.addEventListener("input", () => { const p = now(); meant.set(p, "text"); p.text = text.value; changed(); });
        file.addEventListener("change", async () => {
            const p = now(), [image] = file.files ?? [];
            file.value = ""; // the same one can be chosen again
            if (!image)
                return;
            trouble.hidden = true;
            try {
                p.image = await addPrintImage(image);
                p.text = "";
                if (prints.includes(p))
                    changed();
                if (!(await sendPrintImage(p.image)))
                    tell("Per ora l'immagine si vede solo in questo browser: il server non l'ha presa.");
            }
            catch {
                tell("Questa immagine non si apre: provane un'altra, PNG o JPG.");
            }
        });
        // where it is
        const place = () => now().place;
        function put(p) {
            now().place = cleanPlace(p);
            void show();
            moved();
        }
        const range = (key, min, max, title) => {
            const slider = make("input", { type: "range", min: String(min), max: String(max), title });
            slider.dataset.key = key;
            slider.setAttribute("aria-label", `${label}: ${title.toLowerCase()}`);
            slider.addEventListener("input", () => put({ ...place(), [key]: Number(slider.value) }));
            return slider;
        };
        const zoom = range("zoom", ZOOM.min, ZOOM.max, "Grandezza del disegno"), turn = range("turn", -180, 180, "Rotazione del disegno");
        const box = make("div", { className: "pad" }, canvas, make("div", { className: "pad__controls" }, make("div", { className: "pad__head pad__title" }, make("b", { textContent: label }), value), tabs, what, text, upload, file, trouble, make("label", {}, "Zoom", zoom), make("label", {}, "Ruota", turn), make("div", { className: "pad__head" }, button("quarter", "↻ 90°", "Gira il disegno di un quarto di giro", () => put({ ...place(), turn: place().turn + 90 })), button("home", "Centra", "Di nuovo in mezzo, dritto e alla grandezza di partenza", () => put(HOME)))));
        box.dataset.side = side;
        /** The side as seen from there with its pictures: what falls outside the cubes is faint, and so are the pictures not chosen. */
        async function show() {
            const list = mine(), p = now(), kind = kindOf(p), drawing = ++drawings;
            chosen = list.indexOf(p);
            picks.forEach((b, i) => { b.hidden = i >= list.length; b.classList.toggle("sel", i === chosen); b.setAttribute("aria-pressed", String(i === chosen)); });
            add.hidden = list.length >= PRINTS_PER_SIDE;
            remove.hidden = list.length < 2;
            what.value = kind;
            text.hidden = kind !== "text";
            if (document.activeElement !== text)
                text.value = p.text;
            upload.hidden = kind !== "image";
            zoom.value = String(p.place.zoom);
            if (Number(turn.value) !== -180 || p.place.turn !== 180)
                turn.value = String(p.place.turn); // the two ends are the same turn
            value.textContent = p.place.zoom + "%" + (p.place.turn ? ` ${p.place.turn}°` : "");
            const on = printedSide(cells, side), { width, height, at } = on, k = LONG / Math.max(width, height), dpr = Math.min(2, devicePixelRatio || 1);
            const images = await Promise.all(list.map((one) => picture(on, one, LONG * dpr).catch(() => null)));
            if (drawing !== drawings)
                return;
            canvas.width = Math.round(width * k * dpr);
            canvas.height = Math.round(height * k * dpr);
            canvas.style.width = width * k + "px";
            const g = canvas.getContext("2d"), c = k * dpr, cubes = new Path2D();
            for (const { x, y } of at.values())
                cubes.rect(x * c, (height - 1 - y) * c, c, c);
            g.fillStyle = WOOD;
            g.fill(cubes);
            g.strokeStyle = LINE;
            g.stroke(cubes);
            const lay = (light) => images.forEach((image, i) => {
                if (!image)
                    return;
                g.globalAlpha = light * (i === chosen ? 1 : 0.5);
                g.drawImage(image, 0, 0);
            });
            images.forEach((image, i) => {
                if (!image || list[i].image)
                    return;
                const ink = image.getContext("2d");
                ink.resetTransform();
                ink.globalCompositeOperation = "source-in";
                ink.fillStyle = INK;
                ink.fillRect(0, 0, image.width, image.height);
            });
            lay(0.25);
            g.clip(cubes);
            lay(1);
        }
        const fingers = new Map();
        /** Where the fingers are: their middle, how far apart, and the direction from one to the other (degrees, clockwise). */
        const grip = () => {
            const [a, b = a] = [...fingers.values()];
            return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y), angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
        };
        let from = null;
        const hold = () => { from = fingers.size ? { grip: grip(), place: { ...place() } } : null; };
        canvas.addEventListener("pointerdown", (e) => {
            if (fingers.size === 2)
                return;
            canvas.setPointerCapture(e.pointerId);
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            hold();
        });
        canvas.addEventListener("pointermove", (e) => {
            if (!from || !fingers.has(e.pointerId))
                return;
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const now = grip(), r = canvas.getBoundingClientRect(), start = from.place, two = from.grip.apart > 10;
            put({
                x: start.x + ((now.x - from.grip.x) / r.width) * 100,
                y: start.y - ((now.y - from.grip.y) / r.height) * 100,
                zoom: two ? start.zoom * (now.apart / from.grip.apart) : start.zoom,
                turn: two ? start.turn + now.angle - from.grip.angle : start.turn,
            });
        });
        for (const end of ["pointerup", "pointercancel"])
            canvas.addEventListener(end, (e) => { if (fingers.delete(e.pointerId))
                hold(); });
        canvas.addEventListener("wheel", (e) => {
            e.preventDefault();
            const p = place(), zoom = p.zoom * Math.exp(-e.deltaY * (e.deltaMode ? 30 : 1) * WHEEL);
            put({ ...p, zoom: Math.abs(zoom - p.zoom) < 1 ? p.zoom - Math.sign(e.deltaY) : zoom });
        }, { passive: false });
        canvas.addEventListener("keydown", (e) => {
            const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] ?? [];
            if (dx === undefined)
                return;
            e.preventDefault();
            e.stopPropagation();
            put({ ...place(), x: place().x + dx * KEY_STEP, y: place().y + dy * KEY_STEP });
        });
        return { box, show };
    }
    /** The cards of the sides printed, in their order. */
    function show() {
        mark((side) => printsOn(prints, side).length > 0);
        cards.hidden = !prints.length || !cells.length;
        for (const side of SIDE_NAMES) {
            if (cards.hidden || !printsOn(prints, side).length) {
                made.get(side)?.box.remove();
                continue;
            }
            if (!made.has(side))
                made.set(side, createCard(side));
            const { box, show: draw } = made.get(side);
            if (!box.isConnected) { // where it goes, without moving the others: one of them may be written in
                const after = SIDE_NAMES.slice(SIDE_NAMES.indexOf(side) + 1).map((s) => made.get(s)?.box).find((b) => b?.isConnected);
                cards.insertBefore(box, after ?? null);
            }
            void draw();
        }
    }
    show();
    return {
        /** The choice as a code (code.ts), "" for no print. */
        code: () => encodePrint(prints),
        set(code) { prints = decodePrint(code) ?? []; away.clear(); show(); },
        /** Shows the choice on the figure made of these cells. */
        show(figure) { cells = figure; show(); },
    };
}
