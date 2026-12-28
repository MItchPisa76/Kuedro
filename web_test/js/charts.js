// The charts of the page /stats, drawn as SVG as wide as their box (style: css/stats.css). Each one is a box to call `show` on
// again when the data change; a pointer over it, or the arrow keys, tell the values of a place in the tip.
const SVG = "http://www.w3.org/2000/svg";
function svg(tag, attributes = {}, ...content) {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attributes))
        e.setAttribute(k, String(v));
    e.append(...content);
    return e;
}
const HEIGHT = 250, LEFT = 56, RIGHT = 14, TOP = 26, BOTTOM = 48;
/** Round numbers from 0 to at least `max`, four or five of them. */
export function ticks(max) {
    if (!(max > 0))
        return [0, 1];
    const rough = max / 4, ten = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map((k) => k * ten).find((s) => s >= rough * 0.999);
    return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step);
}
let tipBox = null;
/** The tip near a point of the window; null hides it. */
function showTip(tip, x = 0, y = 0) {
    tipBox ??= document.body.appendChild(Object.assign(document.createElement("div"), { className: "tip", hidden: true }));
    tipBox.hidden = !tip;
    if (!tip)
        return;
    const strong = document.createElement("b");
    strong.textContent = tip.value;
    tipBox.replaceChildren(strong, ...tip.lines.map((t) => Object.assign(document.createElement("span"), { textContent: t })));
    const { width, height } = tipBox.getBoundingClientRect();
    tipBox.style.left = `${Math.max(6, Math.min(innerWidth - width - 6, x - width / 2))}px`;
    tipBox.style.top = `${y - height - 12 > 6 ? y - height - 12 : y + 18}px`;
}
export function createChart(box) {
    let data = null, chosen = -1;
    new ResizeObserver(() => draw()).observe(box);
    function draw() {
        const width = box.clientWidth;
        if (!data || !width)
            return;
        const d = data, n = d.values.length, inner = width - LEFT - RIGHT, floor = HEIGHT - BOTTOM, steps = ticks(d.y.max), top = steps.at(-1);
        const px = (share) => LEFT + share * inner, py = (v) => floor - v / top * (floor - TOP);
        const root = svg("svg", { width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, role: "img", tabindex: 0, "aria-label": d.label });
        for (const v of steps) {
            if (v)
                root.append(svg("line", { class: "grid", x1: LEFT, x2: width - RIGHT, y1: py(v), y2: py(v) }));
            root.append(svg("text", { class: "tick", x: LEFT - 7, y: py(v) + 4, "text-anchor": "end" }, d.y.text(v)));
        }
        root.append(svg("text", { class: "name", x: 0, y: 9 }, d.y.name));
        const place = inner / n;
        if (d.kind === "columns") {
            const gap = Math.min(d.gap ?? 2, place / 3), wide = Math.min(place - gap, d.labels ? 64 : 24);
            d.values.forEach((v, i) => {
                const x = px((i + 0.5) / n) - wide / 2;
                if (d.done)
                    root.append(svg("rect", { class: "done", x: px(i / n), y: floor + 3, width: place, height: 5, "fill-opacity": 0.12 + 0.88 * d.done[i] }));
                if (v > 0) {
                    const h = Math.max(1.5, floor - py(v)), r = Math.min(4, wide / 2, h);
                    root.append(svg("path", { class: "bar", "data-i": i, d: `M${x} ${floor}v${r - h}q0 ${-r} ${r} ${-r}h${wide - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` }));
                }
                if (d.labels)
                    root.append(svg("text", { class: "value", x: x + wide / 2, y: py(v) - 6, "text-anchor": "middle" }, d.labels[i]));
            });
        }
        else {
            root.append(svg("line", { class: "even", x1: px(0), y1: py(0), x2: px(1), y2: py(d.y.max) }));
            const points = [[px(0), py(0)], ...d.values.map((v, i) => [px((i + 1) / n), py(v)])];
            const line = "M" + points.map((p) => p.map((c) => c.toFixed(1)).join(" ")).join("L");
            root.append(svg("path", { class: "wash", d: `${line}L${px(1)} ${floor}L${px(0)} ${floor}Z` }), svg("path", { class: "line", d: line }));
        }
        root.append(svg("line", { class: "axis", x1: LEFT, x2: width - RIGHT, y1: floor, y2: floor }));
        for (const { at, text } of d.x)
            root.append(svg("text", { class: "tick", x: px(at), y: floor + 23, "text-anchor": d.kind === "columns" && d.labels ? "middle" : at === 0 ? "start" : at === 1 ? "end" : "middle" }, text));
        root.append(svg("text", { class: "name", x: px(0.5), y: HEIGHT - 5, "text-anchor": "middle" }, d.xName));
        const cross = svg("line", { class: "cross", y1: TOP, y2: floor }), dot = svg("circle", { class: "dot", r: 5 });
        /** Points at a place: its values in the tip, the place marked. */
        function point(i, tipY, share = (i + 0.5) / n) {
            chosen = i;
            d.onPoint?.(i < 0 ? null : share);
            root.querySelector(".bar.on")?.classList.remove("on");
            if (i < 0) {
                cross.remove();
                dot.remove();
                showTip(null);
                return;
            }
            const x = d.kind === "line" ? px((i + 1) / n) : px((i + 0.5) / n), y = py(d.values[i]), at = root.getBoundingClientRect();
            if (d.kind === "line") {
                for (const a of ["x1", "x2"])
                    cross.setAttribute(a, String(x));
                dot.setAttribute("cx", String(x));
                dot.setAttribute("cy", String(y));
                root.append(cross, dot);
            }
            else
                root.querySelector(`.bar[data-i="${i}"]`)?.classList.add("on");
            showTip(d.tip(i), at.left + x, tipY ?? at.top + y);
        }
        /** Where a pointer is on the axis; null out of it. */
        function shareAt(e) {
            const share = (e.clientX - root.getBoundingClientRect().left - LEFT) / inner;
            return share < -0.02 || share > 1.02 ? null : Math.max(0, Math.min(1, share));
        }
        const indexAt = (share) => Math.max(0, Math.min(n - 1, d.kind === "line" ? Math.round(share * n) - 1 : Math.floor(share * n)));
        root.addEventListener("pointermove", (e) => {
            const share = shareAt(e);
            if (share === null)
                point(-1);
            else
                point(indexAt(share), e.clientY, share);
        });
        root.addEventListener("click", (e) => { const share = shareAt(e); if (share !== null)
            d.onPick?.(share); });
        root.addEventListener("pointerleave", () => point(-1));
        root.addEventListener("blur", () => point(-1));
        root.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && chosen >= 0)
                d.onPick?.((chosen + 0.5) / n);
            const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (!step)
                return;
            e.preventDefault();
            point(Math.max(0, Math.min(n - 1, chosen + step)));
        });
        box.replaceChildren(root);
    }
    return { show(next) { data = next; chosen = -1; showTip(null); draw(); } };
}
