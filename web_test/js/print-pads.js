import { HOME, SIDES, ZOOM, cleanPlace, printedSide } from "./face-print.js?v=f266e5d34c";
import { picture } from "./print-picture.js?v=f266e5d34c";
const LONG = 132; // the longer side of a view, in CSS pixels
const WOOD = "#e2c08d", LINE = "rgba(90, 60, 20, 0.35)", INK = "#6b3f10";
const WHEEL = 0.0012, KEY_STEP = 2;
/** The pads in `holder`; moved: the player moves, resizes or turns a picture (`print.places` is changed). */
export function createPrintPads(holder, moved) {
    let print = { sides: [], text: "", places: {} }, cells = [];
    const pads = new Map();
    function createPad(side) {
        const box = document.createElement("div"), canvas = document.createElement("canvas");
        const home = document.createElement("button"), quarter = document.createElement("button"), value = document.createElement("output");
        const { label } = SIDES[side];
        box.className = "pad";
        box.dataset.side = side;
        canvas.tabIndex = 0;
        canvas.setAttribute("role", "group");
        canvas.setAttribute("aria-label", `${label}: trascina il disegno, o spostalo con le frecce`);
        canvas.title = "Trascina per spostare, rotella per ingrandire; due dita per ingrandire e girare";
        const range = (key, min, max, what) => {
            const slider = document.createElement("input");
            slider.type = "range";
            slider.dataset.key = key;
            slider.min = String(min);
            slider.max = String(max);
            slider.title = what;
            slider.setAttribute("aria-label", `${label}: ${what.toLowerCase()}`);
            slider.addEventListener("input", () => put({ ...place(), [key]: Number(slider.value) }));
            return slider;
        };
        const zoom = range("zoom", ZOOM.min, ZOOM.max, "Grandezza del disegno"), turn = range("turn", -180, 180, "Rotazione del disegno");
        quarter.textContent = "↻ 90°";
        quarter.title = "Gira il disegno di un quarto di giro";
        quarter.dataset.act = "quarter";
        quarter.addEventListener("click", () => put({ ...place(), turn: place().turn + 90 }));
        home.dataset.act = "home";
        home.textContent = "Centra";
        home.title = "Di nuovo in mezzo, dritto e alla grandezza di partenza";
        const name = document.createElement("b"), head = document.createElement("div"), buttons = document.createElement("div");
        name.textContent = label;
        head.append(name, value);
        buttons.append(quarter, home);
        const row = (text, slider) => {
            const l = document.createElement("label");
            l.append(text, slider);
            return l;
        };
        box.append(head, canvas, row("Zoom", zoom), row("Ruota", turn), buttons);
        let on = null, asked = 0;
        const place = () => print.places[side] ?? HOME;
        function put(p) {
            print.places[side] = cleanPlace(p);
            show();
            moved();
        }
        /** The side as seen from there, the picture on it; what falls outside the cubes is faint. */
        async function show() {
            const p = place(), mine = ++asked;
            zoom.value = String(p.zoom);
            if (Number(turn.value) !== -180 || p.turn !== 180)
                turn.value = String(p.turn); // the two ends are the same turn
            value.textContent = p.zoom + "%" + (p.turn ? ` ${p.turn}°` : "");
            on = printedSide(cells, side);
            const { width, height, at } = on, k = LONG / Math.max(width, height), dpr = Math.min(2, devicePixelRatio || 1);
            const image = await picture(on, print.text, p, LONG * dpr).catch(() => null);
            if (mine !== asked)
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
            if (!image)
                return;
            const ink = image.getContext("2d");
            ink.resetTransform();
            ink.globalCompositeOperation = "source-in";
            ink.fillStyle = INK;
            ink.fillRect(0, 0, image.width, image.height);
            g.globalAlpha = 0.25;
            g.drawImage(image, 0, 0);
            g.globalAlpha = 1;
            g.clip(cubes);
            g.drawImage(image, 0, 0);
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
        home.addEventListener("click", () => put(HOME));
        return { box, show };
    }
    return {
        /** The pads of this print, on the figure made of these cells. */
        show(now, figure) {
            [print, cells] = [now, figure];
            holder.hidden = !print.sides.length || !cells.length;
            if (holder.hidden)
                return;
            for (const [side, { box }] of pads)
                if (!print.sides.includes(side))
                    box.remove();
            for (const side of Object.keys(SIDES)) {
                if (!print.sides.includes(side))
                    continue;
                if (!pads.has(side))
                    pads.set(side, createPad(side));
                const { box, show } = pads.get(side);
                holder.append(box); // in the order of the sides
                void show();
            }
        },
    };
}
