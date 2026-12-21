// A small depth buffer for the canvas renderer (pure, tested in tests/raster.test.mjs). The faces are drawn
// far to near (painter's algorithm); the lines, thin, need a real test: an outline seen through the piece in
// front of it must not show. The opaque faces are written here at a lower resolution, then every line is
// drawn only where it is not behind them.
export class DepthBuffer {
    scale;
    w = 0;
    h = 0;
    data = new Float32Array(0);
    /** Canvas pixels per depth pixel. */
    constructor(scale = 2) {
        this.scale = scale;
    }
    /** Sizes the buffer for a canvas of cw x ch pixels (kept when the size is the same). */
    resize(cw, ch) {
        const w = Math.max(1, Math.ceil(cw / this.scale)), h = Math.max(1, Math.ceil(ch / this.scale));
        if (w !== this.w || h !== this.h) {
            this.w = w;
            this.h = h;
            this.data = new Float32Array(w * h).fill(Infinity);
        }
    }
    /** Empties a box of the canvas (canvas pixels). */
    clear(x, y, bw, bh) {
        const x0 = Math.max(0, Math.floor(x / this.scale)), y0 = Math.max(0, Math.floor(y / this.scale));
        const x1 = Math.min(this.w, Math.ceil((x + bw) / this.scale)), y1 = Math.min(this.h, Math.ceil((y + bh) / this.scale));
        for (let j = y0; j < y1; j++)
            this.data.fill(Infinity, j * this.w + x0, j * this.w + x1);
    }
    /**
     * Writes a convex polygon: pts = x, y canvas pixels per corner, ws = the corners' distance (clip w).
     * The distance goes linearly in 1/w across the screen (perspective).
     */
    fill(pts, ws) {
        const n = ws.length, k = 1 / this.scale;
        for (let i = 1; i + 1 < n; i++)
            this.triangle(pts[0] * k, pts[1] * k, 1 / ws[0], pts[i * 2] * k, pts[i * 2 + 1] * k, 1 / ws[i], pts[i * 2 + 2] * k, pts[i * 2 + 3] * k, 1 / ws[i + 1]);
    }
    triangle(x0, y0, q0, x1, y1, q1, x2, y2, q2) {
        const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (Math.abs(area) < 1e-9)
            return;
        const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1, x2)));
        const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1, y2)));
        const inv = 1 / area, d = this.data, w = this.w;
        for (let y = minY; y <= maxY; y++) {
            const py = y + 0.5;
            for (let x = minX; x <= maxX; x++) {
                const px = x + 0.5;
                const b0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * inv;
                const b1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * inv;
                const b2 = 1 - b0 - b1;
                // a little outside counts too: the low resolution must not leave holes along the edges
                if (b0 < -0.02 || b1 < -0.02 || b2 < -0.02)
                    continue;
                const z = 1 / (b0 * q0 + b1 * q1 + b2 * q2);
                const i = y * w + x;
                if (z < d[i])
                    d[i] = z;
            }
        }
    }
    /** True when a point at canvas (x, y), distance z, is not behind what was written (tol: a fraction of z). */
    visible(x, y, z, tol = 0.02) {
        const i = Math.floor(x / this.scale), j = Math.floor(y / this.scale);
        if (i < 0 || j < 0 || i >= this.w || j >= this.h)
            return true;
        return z <= this.data[j * this.w + i] * (1 + tol);
    }
    /**
     * The parts of a segment (canvas a -> b, distances wa, wb) not hidden, as [t0, t1] spans of 0..1.
     */
    visibleSpans(ax, ay, wa, bx, by, wb, tol = 0.02) {
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / this.scale));
        const spans = [];
        let start = -1;
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const z = 1 / ((1 - t) / wa + t / wb);
            const on = this.visible(ax + (bx - ax) * t, ay + (by - ay) * t, z, tol);
            if (on && start < 0)
                start = t;
            if (!on && start >= 0) {
                spans.push([start, Math.max(start, (s - 0.5) / steps)]);
                start = -1;
            }
        }
        if (start >= 0)
            spans.push([start, 1]);
        return spans;
    }
}
