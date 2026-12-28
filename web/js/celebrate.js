// The party when a figure is finished: fireworks and confetti on a canvas over the page, a surprise
// chosen at random (what the 3D pieces do is up to the page, see app/party.ts) and a message.
// No three.js here: only a 2D canvas, so the page and the tests are not slowed when nothing happens.
import { msg } from "./i18n.js?v=1df1652d15";
/** What may happen to the pieces (app/piece-view.ts) — one at random each time. */
export const SURPRISES = ["rainbow", "hop", "spin"];
const MESSAGES = [
    msg("Fantastico!"), msg("Che maestro!"), msg("Incastro perfetto!"), msg("Bravissimo!"), msg("Da campione!"),
    msg("Ogni pezzo al suo posto!"), msg("Geniale!"), msg("Che spettacolo!"),
];
const COLORS = ["#ff4d6d", "#ffd75a", "#4dd9ff", "#7cff6b", "#c77dff", "#ff9f43", "#ffffff"];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/**
 * Starts the party over `parent` for `seconds` (fireworks, then confetti raining down). Returns
 * { surprise, message, stop }. With «reduce motion» only a short burst of confetti.
 */
export function celebrate(parent = document.body, seconds = 6) {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const canvas = document.createElement("canvas");
    canvas.className = "party";
    canvas.setAttribute("aria-hidden", "true");
    parent.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0, H = 0;
    const size = () => {
        W = canvas.clientWidth;
        H = canvas.clientHeight;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener("resize", size);
    const rockets = [], sparks = [], confetti = [];
    const length = reduce ? 1.5 : seconds;
    let t = 0, nextRocket = 0, last = performance.now(), raf = 0, stopped = false;
    const launch = () => rockets.push({
        x: W * (0.15 + Math.random() * 0.7), y: H + 10,
        vx: (Math.random() - 0.5) * 60, vy: -(H * (0.9 + Math.random() * 0.35)),
        color: pick(COLORS), fuse: 0.75 + Math.random() * 0.45,
    });
    const burst = (x, y, color) => {
        const n = 70 + Math.floor(Math.random() * 50), ring = Math.random() < 0.3;
        const second = Math.random() < 0.4 ? pick(COLORS) : color;
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
            const v = (ring ? 220 : 60 + Math.random() * 200) * (0.8 + Math.random() * 0.4);
            sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.1 + Math.random() * 0.6, age: 0, color: i % 2 ? color : second });
        }
    };
    const rain = (n) => {
        for (let i = 0; i < n; i++)
            confetti.push({
                x: Math.random() * W, y: -20 - Math.random() * H * 0.5, vy: 80 + Math.random() * 120, sway: Math.random() * 6,
                spin: (Math.random() - 0.5) * 12, a: Math.random() * 6, w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, color: pick(COLORS),
            });
    };
    rain(reduce ? 60 : 120);
    function step(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        t += dt;
        ctx.clearRect(0, 0, W, H);
        if (!reduce && t < length - 1.5 && t >= nextRocket) {
            launch();
            nextRocket = t + 0.25 + Math.random() * 0.45;
        }
        if (!reduce && Math.abs(t - length / 2) < dt)
            rain(120); // a second wave of confetti half way
        for (let i = rockets.length - 1; i >= 0; i--) {
            const r = rockets[i];
            r.fuse -= dt;
            r.vy += 500 * dt;
            r.x += r.vx * dt;
            r.y += r.vy * dt;
            ctx.fillStyle = r.color;
            ctx.beginPath();
            ctx.arc(r.x, r.y, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 0.35;
            ctx.fillRect(r.x - 1, r.y, 2, 26); // the trail
            ctx.globalAlpha = 1;
            if (r.fuse <= 0 || r.vy > 0) {
                burst(r.x, r.y, r.color);
                rockets.splice(i, 1);
            }
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
            const s = sparks[i];
            s.age += dt;
            if (s.age > s.life) {
                sparks.splice(i, 1);
                continue;
            }
            s.vx *= 1 - 1.6 * dt;
            s.vy = s.vy * (1 - 1.6 * dt) + 140 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            ctx.globalAlpha = 1 - s.age / s.life;
            ctx.fillStyle = s.color;
            const r = 2.6 * (1 - s.age / s.life) + 1.2;
            ctx.beginPath();
            ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
            ctx.fill();
        }
        for (let i = confetti.length - 1; i >= 0; i--) {
            const c = confetti[i];
            c.y += c.vy * dt;
            c.a += c.spin * dt;
            c.x += Math.sin(t * 3 + c.sway) * 30 * dt;
            if (c.y > H + 20) {
                confetti.splice(i, 1);
                continue;
            }
            ctx.globalAlpha = t > length - 1 ? Math.max(0, length - t) : 1;
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.rotate(c.a);
            ctx.scale(1, Math.cos(c.a * 1.7));
            ctx.fillStyle = c.color;
            ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
            ctx.restore();
        }
        ctx.globalAlpha = 1;
        if (t < length || sparks.length)
            raf = requestAnimationFrame(step);
        else
            stop();
    }
    function stop() {
        if (stopped)
            return;
        stopped = true;
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", size);
        canvas.remove();
    }
    raf = requestAnimationFrame(step);
    return { surprise: reduce ? "none" : pick(SURPRISES), message: pick(MESSAGES), seconds: length, stop };
}
