// What every file of browser tests uses: section() to add one, check(), the pages with a stand-in server, and
// runSections(), which opens the browser and runs them (called by ../e2e.mjs).
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startServer } from "../../scripts/serve.mjs";
import { fakeDb, fakeFigures, fakeProfiles } from "../fake-db.mjs";

export const { chromium, devices } = createRequire(import.meta.url)("playwright");
const here = fileURLToPath(new URL("../..", import.meta.url));
export const WEBTS = process.env.E2E_TARGET === "webts";
const dir = WEBTS ? here + "dist-webts" : existsSync(here + "dist/index.html") ? here + "dist" : here.replace(/\/$/, "");
if (WEBTS && !existsSync(dir + "/index.html")) throw new Error("dist-webts/ is missing: run npm run build first");
/** Makes a page with no WebGL: canvas.getContext("webgl...") gives null, as in a browser without it. */
export const noWebGL = () => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    return /webgl/i.test(type) ? null : get.call(this, type, ...rest);
  };
};

// sections: registered by section(), run by runSections() at the end of the file
export const sections = [];
export function section(name, what, fn) { sections.push({ name, what, fn }); }
export const current = new AsyncLocalStorage();
/** Logs a check in the running section; the section's lines are printed together when it ends. */
export const check = (ok, what) => {
  const s = current.getStore();
  s.lines.push(`${ok ? "ok  " : "FAIL"} ${process.env.E2E_TIME ? `[${((Date.now() - s.t0) / 1000).toFixed(1)} s] ` : ""}${what}`);
  if (!ok) s.failed = true;
};
/** Page errors and console errors go to the section that opened the page. */
/** expected: the errors a section causes on purpose. */
export function trackErrors(page, expected = null) {
  const s = current.getStore();
  page.on("pageerror", (e) => { if (!expected?.test(e.message)) s.errors.push(e.message); });
  page.on("console", (m) => { const text = `${m.text()} ${m.location().url}`; if (m.type() === "error" && !expected?.test(text)) s.errors.push(text); });
}
/** The browser and the address of the game, once runSections() has started them. */
export let browser, url;

/** Taps "Aiuto", waits for the suggested place, and returns it (null if none came). */
export async function hint(page) {
  const seq = await page.evaluate(() => window.kuedroTest.hint()?.seq ?? -1);
  await page.tap("#hint");
  try {
    // wait for a new hint, not the one already shown
    await page.waitForFunction((n) => (window.kuedroTest.hint()?.seq ?? -1) > n, seq, { timeout: 15000 });
  } catch { return null; }
  return page.evaluate(() => window.kuedroTest.hint());
}
/** The answer of a piece put down (kuedroTest.reaction), caught while it moves; null if none came. */
export const reactionOf = (page, name) => page.waitForFunction((n) => { const r = window.kuedroTest.reaction(n); return r && r.moved > 0.03 && r; }, name, { timeout: 20000 }).then((h) => h.jsonValue(), () => null);
/** Solves with hints: each one is shown, then the piece is put there (as the player would). */
export async function solveWithHints(page) {
  for (let i = 0; i < 16 && !(await page.isVisible("#solved")); i++) {
    if (!(await hint(page))) break;
    await page.evaluate(() => window.kuedroTest.placeHint());
    await page.waitForTimeout(150);
  }
}

// the game's database server is never reached by the tests: a stand-in answers from data/goals.json
export const DB = "https://kuedro.myqnapcloud.com:3004/query?*";
export const FIGURES = /^https:\/\/kuedro\.myqnapcloud\.com:3004\/figures([/?].*)?$/;
export const SHARED = /^https:\/\/kuedro\.myqnapcloud\.com:3004\/profiles(\?.*)?$/;
export const allGoals = JSON.parse(readFileSync(new URL("../../data/goals.json", import.meta.url), "utf8"));
/** Waits until the pieces and the camera are at rest (window.kuedroTest.settled), so screen positions hold. */
export async function settle(page, timeout = 20000) {
  // two frames first: what was just changed (a view, a move) is seen by the game before its answer counts
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(() => window.kuedroTest.settled(), null, { timeout }).catch(() => {});
}
// the shared profiles of the tests: the real file may change, the tests must not
export const PROFILES = { semplice: { name: "semplice", settings: { hints: 1, zones: false, arrows: false, solLocal: false, zoomBtns: "auto" }, color: "multi", controls: "gesti", panel: ["color", "help"] } };
/** A figure as a row of goalsNT, and one of its solutions as a row of solutionsNT (SQLServer goals-nt.js, solutions-nt.js). */
export const rowOf = (name, cells, level, opts = "") => {
  const low = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i]))), at = cells.map((c) => c.map((v, i) => v - low[i]));
  const [X, Y, Z] = [0, 1, 2].map((i) => Math.max(...at.map((c) => c[i])) + 1), full = new Set(at.map(String)), ids = new Map();
  const seeds = Array.from({ length: Y }, (_, p) => Array.from({ length: Z }, (_, z) => Array.from({ length: X }, (_, x) => {
    const k = `${x},${Y - 1 - p},${z}`;
    return full.has(k) ? (ids.set(k, ids.size + 1), ids.size) : 0;
  })));
  return { row: { name, level: String(level), hashSeeds: JSON.stringify(seeds), opts }, idOf: (c) => ids.get(String(c.map((v, i) => v - low[i]))) };
};
export async function open(options, query = "", expected = null) {
  const ctx = await browser.newContext(options);
  await ctx.route(DB, fakeDb(allGoals));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  const page = await ctx.newPage();
  trackErrors(page, expected);
  await page.goto(url + full(query));
  await page.waitForSelector("#tray .card", { state: "attached" });
  return { ctx, page };
}
/** The tests play the full game (?advanced=1) unless the query says "simple" (the game with no parameter). */
function full(query) {
  if (query === "simple") return "";
  return query ? query.replace(/^\?/, "?advanced=1&") : "?advanced=1";
}
export const goalsJson = JSON.parse(readFileSync(new URL("../../data/goals.json", import.meta.url), "utf8"));

/** Runs these sections, E2E_JOBS at a time, and ends the process: 0 if all went well. */
export async function runSections(picked) {
  const server = await startServer({ dir, port: 0, quiet: true, mounts: { "/web/": here + "dist", "/webTS/": here + "dist-webts", "/build/": here + "dist-build/build", "/buildTS/": here + "dist-build/buildTS", "/db/": here + "dist-build/db", "/stats/": here + "dist-build/stats", "/viewer/": here + "dist-build/viewer", "/viewerTS/": here + "dist-build/viewerTS" } });
  url = `http://localhost:${server.address().port}/index.html`;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    // webts: a browser with no GPU at all (the 2D canvas drawn by the CPU, as where WebGL is missing);
    // a 2D canvas "accelerated" by SwiftShader would be far slower than that
    args: WEBTS ? ["--disable-gpu", "--disable-accelerated-2d-canvas"] : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  {
    // every page of every test: no figures or profiles of other players (never the real server), and for webts no WebGL
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (...a) => {
      const ctx = await newContext(...a);
      await ctx.route(FIGURES, fakeFigures());
      await ctx.route(SHARED, fakeProfiles());
      if (WEBTS) await ctx.addInitScript(noWebGL);
      return ctx;
    };
  }
  const jobs = Math.max(1, Number(process.env.E2E_JOBS) || 3);
  const queue = picked.slice();
  let failed = false;
  const t0 = Date.now();
  const worker = async () => {
    for (let s; (s = queue.shift()); ) {
      const st = { lines: [], errors: [], failed: false, t0: Date.now() };
      const t = Date.now();
      try {
        await current.run(st, s.fn);
      } catch (e) {
        st.failed = true;
        st.lines.push("FAIL " + (e.stack || e));
      }
      current.run(st, () => check(st.errors.length === 0, "no page errors" + (st.errors.length ? ":\n  " + st.errors.join("\n  ") : "")));
      console.log(`\n== ${s.name} (${((Date.now() - t) / 1000).toFixed(1)} s) ${st.failed ? "FAIL" : "ok"}\n` + st.lines.join("\n"));
      if (st.failed) failed = true;
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(jobs, picked.length) }, worker));
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`\n${picked.length} sections in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${failed ? "FAILED" : "all ok"}`);
  process.exit(failed ? 1 : 0);
}
