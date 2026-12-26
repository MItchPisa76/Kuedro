// Browser tests (Playwright): the game on a phone and on a desktop, the photo import, the challenge, the
// viewers. Serves dist/ when it exists (run `npm run build` first), else the sources.
//
// The tests are split into named sections (see `section(...)` below and the table in web-src/CLAUDE.md):
//   node tests/e2e.mjs                    all sections, E2E_JOBS at a time (default 3)
//   node tests/e2e.mjs sfida viewer       only these sections (a name or the start of one: "foto" = all foto-*)
//   node tests/e2e.mjs --list             the sections and what they cover
// Optional: CHROMIUM_PATH=/path/to/chromium to use a browser already on the machine.
// E2E_TARGET=webts: the same tests on the version without WebGL (dist-webts/, published at /webTS), in a
// browser where WebGL is switched off.
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startServer } from "../scripts/serve.mjs";
import { sampleDatabase, searchDatabase, serverAnswer } from "./sqlite-server.mjs";
import { fakeDb, fakeFigures, fakeProfiles } from "./fake-db.mjs";
import { encodeFigure } from "../js/figures.js";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const here = fileURLToPath(new URL("..", import.meta.url));
const WEBTS = process.env.E2E_TARGET === "webts";
const dir = WEBTS ? here + "dist-webts" : existsSync(here + "dist/index.html") ? here + "dist" : here.replace(/\/$/, "");
if (WEBTS && !existsSync(dir + "/index.html")) throw new Error("dist-webts/ is missing: run npm run build first");
/** Makes a page with no WebGL: canvas.getContext("webgl...") gives null, as in a browser without it. */
const noWebGL = () => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    return /webgl/i.test(type) ? null : get.call(this, type, ...rest);
  };
};

// sections: registered by section(), run by run() at the end of the file
const sections = [];
function section(name, what, fn) { sections.push({ name, what, fn }); }
const current = new AsyncLocalStorage();
/** Logs a check in the running section; the section's lines are printed together when it ends. */
const check = (ok, what) => {
  const s = current.getStore();
  s.lines.push(`${ok ? "ok  " : "FAIL"} ${process.env.E2E_TIME ? `[${((Date.now() - s.t0) / 1000).toFixed(1)} s] ` : ""}${what}`);
  if (!ok) s.failed = true;
};
/** Page errors and console errors go to the section that opened the page. */
/** expected: the errors a section causes on purpose. */
function trackErrors(page, expected = null) {
  const s = current.getStore();
  page.on("pageerror", (e) => { if (!expected?.test(e.message)) s.errors.push(e.message); });
  page.on("console", (m) => { const text = `${m.text()} ${m.location().url}`; if (m.type() === "error" && !expected?.test(text)) s.errors.push(text); });
}
let browser, url;


/** Taps "Aiuto", waits for the suggested place, and returns it (null if none came). */
async function hint(page) {
  const seq = await page.evaluate(() => window.kuedroTest.hint()?.seq ?? -1);
  await page.tap("#hint");
  try {
    // wait for a new hint, not the one already shown
    await page.waitForFunction((n) => (window.kuedroTest.hint()?.seq ?? -1) > n, seq, { timeout: 15000 });
  } catch { return null; }
  return page.evaluate(() => window.kuedroTest.hint());
}
/** The answer of a piece put down (kuedroTest.reaction), caught while it moves; null if none came. */
const reactionOf = (page, name) => page.waitForFunction((n) => { const r = window.kuedroTest.reaction(n); return r && r.moved > 0.03 && r; }, name, { timeout: 20000 }).then((h) => h.jsonValue(), () => null);
/** Solves with hints: each one is shown, then the piece is put there (as the player would). */
async function solveWithHints(page) {
  for (let i = 0; i < 16 && !(await page.isVisible("#solved")); i++) {
    if (!(await hint(page))) break;
    await page.evaluate(() => window.kuedroTest.placeHint());
    await page.waitForTimeout(150);
  }
}

// the game's database server is never reached by the tests: a stand-in answers from data/goals.json
const DB = "https://kuedro.myqnapcloud.com:3004/query?*";
const FIGURES = /^https:\/\/kuedro\.myqnapcloud\.com:3004\/figures([/?].*)?$/;
const SHARED = /^https:\/\/kuedro\.myqnapcloud\.com:3004\/profiles(\?.*)?$/;
const allGoals = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));
/** Waits until the pieces and the camera are at rest (window.kuedroTest.settled), so screen positions hold. */
async function settle(page, timeout = 20000) {
  // two frames first: what was just changed (a view, a move) is seen by the game before its answer counts
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(() => window.kuedroTest.settled(), null, { timeout }).catch(() => {});
}
// the shared profiles of the tests: the real file may change, the tests must not
const PROFILES = { semplice: { name: "semplice", settings: { hints: 1, zones: false, arrows: false, solLocal: false, zoomBtns: "auto" }, color: "multi", controls: "gesti", panel: ["color", "help"] } };
/** A figure as a row of goalsNT, and one of its solutions as a row of solutionsNT (SQLServer goals-nt.js, solutions-nt.js). */
const rowOf = (name, cells, level, opts = "") => {
  const low = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i]))), at = cells.map((c) => c.map((v, i) => v - low[i]));
  const [X, Y, Z] = [0, 1, 2].map((i) => Math.max(...at.map((c) => c[i])) + 1), full = new Set(at.map(String)), ids = new Map();
  const seeds = Array.from({ length: Y }, (_, p) => Array.from({ length: Z }, (_, z) => Array.from({ length: X }, (_, x) => {
    const k = `${x},${Y - 1 - p},${z}`;
    return full.has(k) ? (ids.set(k, ids.size + 1), ids.size) : 0;
  })));
  return { row: { name, level: String(level), hashSeeds: JSON.stringify(seeds), opts }, idOf: (c) => ids.get(String(c.map((v, i) => v - low[i]))) };
};
async function open(options, query = "", expected = null) {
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
const goalsJson = JSON.parse(readFileSync(new URL("../data/goals.json", import.meta.url), "utf8"));

section("telefono-gesti", "Telefono: senza figura si apre la scelta figura; i comandi sono a gesti", async () => {
  let ctx, page;
  // Phone: opened with no figure, the figure picker shows first; the controls are gestures from the start.
  ({ ctx, page } = await open({ ...devices["Pixel 7"] }));
  check((await page.evaluate(() => window.kuedroTest.controls())) === "gesti", "phone: the controls are gestures from the start");
  await ctx.close();
});

section("telefono", "Telefono con «Bottoni»: pezzo fuori dalla scatola, Aiuto, risolvi, Gioca ancora", async () => {
  let ctx, page;
  // Phone with the buttons («Bottoni»): move a piece out of the box with the pads.
  ({ ctx, page } = await open({ ...devices["Pixel 7"] }, "?controls=bottoni"));
  check(await page.isVisible("#goalPanel"), "phone: with no figure in the address the figure picker opens");
  check(!(await page.isVisible("#tray")), "phone: no tray of pieces under the figure picker");
  check((await page.$$("#goalGrid .card")).length === 7, "phone: the picker lists the 7 target figures");
  await page.tap("#goalClose");
  // place a piece, move it out of the box (the tray comes once the picker is closed: wait for it)
  await page.waitForSelector("#tray .card", { state: "visible", timeout: 5000 }).catch(() => {});
  check((await page.isVisible("#tray")) && (await page.$$("#tray .card")).length === 13, "phone: the tray once the game starts, 13 cards");
  await (await page.$$("#tray .card"))[0].tap();
  await page.waitForFunction(() => window.kuedroTest.settled(), null, { timeout: 5000 }).catch(() => {});
  const start = await page.evaluate(() => ({ out: window.kuedroTest.outBy("X"), state: window.kuedroTest.piece("X").state, at: window.kuedroTest.screen("X") }));
  check(start.out >= 1 && start.state === "outside", `phone: a piece from the tray is laid round the figure, not in it (${JSON.stringify(start)})`);
  check(start.at.x > 0 && start.at.x < 412 && start.at.y > 0 && start.at.y < 915, `phone: and in sight (${JSON.stringify(start.at)})`);
  await page.evaluate(() => window.kuedroTest.inFigure("X"));
  // pushed to the left: first partly out of the box (shown as outside), then right out (back to the tray)
  let sawOutside = false, maxOut = 0;
  for (let i = 0; i < 24 && (await page.isVisible("#controls")); i++) {
    await page.tap('[data-move="left"]');
    await page.waitForTimeout(120);
    if ((await page.isVisible("#controls")) && /fuori/i.test(await page.textContent("#pieceStatus"))) sawOutside = true;
    maxOut = Math.max(maxOut, (await page.evaluate(() => window.kuedroTest.outBy("X"))) ?? 0);
  }
  check(sawOutside, "phone: a piece partly out of the box is shown as outside");
  check(maxOut === 3, "phone: a piece right out of the box stays on the table until 3 steps away (it was out by " + maxOut + ")");
  check(!(await page.isVisible("#controls")) && !(await page.evaluate(() => window.kuedroTest.piece("X").onBoard)),
    "phone: a piece pushed right out of the box goes back to the tray");
  // a hint shows a place without moving the piece; the next tap shows another place for the same piece
  const h1 = await hint(page);
  check(!!h1 && !h1.there, "phone: a hint shows a place and does not move the piece there");
  await page.waitForTimeout(100);
  const h2 = await hint(page);
  check(!!h2 && h2.piece === h1.piece && JSON.stringify(h2.cells) !== JSON.stringify(h1.cells), "phone: the next hint shows another place for the same piece");
  await solveWithHints(page);
  check(await page.isVisible("#solved"), "phone: following the hints solves the puzzle");
  check((await page.isHidden("#againAsk")) && (await page.isHidden("#againSame")) && (await page.isHidden("#againFewerRow")), "phone: started empty, only «Gioca ancora» is offered");
  await page.tap("#again");
  check((await page.textContent("#progress")).trim().startsWith("0"), "phone: play again empties the box");
  await ctx.close();
});

section("quadrato", "Telefono: scelta del Quadrato, anteprima, conteggio soluzioni (database e locale)", async () => {
  let ctx, page;
  // Phone: pick another target figure and solve it following the hints.
  ({ ctx, page } = await open({ ...devices["Pixel 7"] }));
  await (await page.$$("#goalGrid .card"))[0].tap();
  await page.waitForURL(/goal=Square8x8/);
  await page.waitForSelector("#tray .card", { state: "attached" });
  await page.waitForFunction(() => window.kuedroTest.preview().open && !window.kuedroTest.preview().busy, null, { timeout: 10000 });
  {
    const pv = await page.evaluate(() => window.kuedroTest.preview());
    check(pv.source === "db" && pv.total === 1 && pv.index === 0 && (await page.inputValue("#pvIndex")) === "1" && (await page.textContent("#pvGoal")).includes("Quadrato"),
      `phone: a figure chosen opens the solution to play, with its number in the database (${JSON.stringify({ ...pv, solution: !!pv.solution })})`);
  }
  await page.tap("#pvBack");
  check(await page.isVisible("#goalPanel") && !(await page.isVisible("#previewPanel")) && (await page.textContent("#goalChosen")).includes("Quadrato") && await page.isVisible("#photoBtn"),
    "phone: from the solution back to the menu, with the photos to import and «Gioca»");
  check((await page.isDisabled("#goalPlay")) && /riconosciuti dalle foto/.test(await page.textContent("#goalImported")), "phone: «Gioca» is off until the photos are recognised, and the menu says so");
  await page.tap("#goalClose");
  check(!(await page.isVisible("#goalPanel")), "phone: ✕ closes the menu for a free game");
  check((await page.textContent("#goalName")).includes("Quadrato"), "phone: the square is loaded");
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  check(!(await page.isVisible("#goalPanel")), "phone: with a figure in the address the picker stays closed");
  for (let i = 0; i < 4; i++) { await hint(page); await page.evaluate(() => window.kuedroTest.placeHint()); await page.waitForTimeout(150); }
  // the hints may lay a piece where no solution of the stand-in database has it: then it counts on the
  // device ("nessuna nel database"), never «Nessuna soluzione» for a board that still has some
  await page.waitForFunction(() => /Soluzioni nel database: \d|Soluzioni possibili: (più di )?\d.*nessuna nel database/.test(document.getElementById("solCount").textContent), null, { timeout: 30000 });
  check(!/Nessuna soluzione/.test(await page.textContent("#solCount")), "phone: pieces laid by the hints never give «Nessuna soluzione»");
  check(true, "phone: the database's count for the pieces placed shows: " + (await page.textContent("#solCount")));
  // counted on the device only when asked in the settings
  await page.tap("#settingsBtn");
  await page.tap("#setSolLocal");
  await page.tap("#settingsClose");
  await page.waitForFunction(() => /Soluzioni possibili: \d/.test(document.getElementById("solCount").textContent), null, { timeout: 30000 });
  check(true, "phone: the count of possible solutions on the device shows: " + (await page.textContent("#solCount")));
  await page.tap("#settingsBtn");
  await page.tap("#setSolLocal");
  await page.tap("#settingsClose");
  await solveWithHints(page);
  check(await page.isVisible("#solved"), "phone: the hints solve the square");
  check(/ 1 soluzione nel database/.test(await page.textContent("#solvedInfo")), "phone: the solved banner shows the database's count, not the file's: " + (await page.textContent("#solvedInfo")));
  await ctx.close();
});

section("jolly", "La scelta della forma del jolly lascia vedere la figura (telefono, telefono girato, desktop)", async () => {
  for (const [name, width, height] of [["phone", 390, 844], ["small phone", 360, 640], ["phone on its side", 667, 375], ["desktop", 1280, 800]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await ctx.newPage();
    trackErrors(page);
    await page.goto(url + "?advanced=1&db=off&fresh=1");
    await page.waitForFunction(() => window.kuedroTest);
    const box = (sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width }; }, sel);
    await page.click("#goalClose");
    const jolly = page.locator("#tray .card").last();
    await jolly.click();
    await page.waitForFunction(() => window.kuedroTest.settled());
    const p = await box("#jollyPanel"), { fa } = await page.evaluate(() => window.kuedroTest.cam());
    const apart = p.left >= fa.right || p.right <= fa.left || p.top >= fa.bottom;
    check(p.width > 0 && apart, `jolly, ${name}: the forms open beside the figure, not over it`);
    check(fa.right - fa.left >= 200 && fa.bottom - fa.top >= 180, `jolly, ${name}: room for the figure (${Math.round(fa.right - fa.left)} x ${Math.round(fa.bottom - fa.top)})`);
    const last = page.locator("#jollyGrid .card").last();
    const form = await last.locator(".card__label").textContent();
    await last.click(); // scrolls to it
    check((await page.textContent("#pieceName")).includes(form) && (await page.isVisible("#jollyPanel")), `jolly, ${name}: the last form can be reached and chosen (${form})`);
    await page.click("#jollyClose");
    check(!(await page.isVisible("#jollyPanel")) && (await page.isVisible("#controls")), `jolly, ${name}: closed, the controls are there`);
    await ctx.close();
  }
  // a flat figure offers only the flat forms, the others all of them
  for (const [goal, n, first] of [["Square8x8", 8, "MI"], ["Triangle", 8, "MI"], ["Cube4x4x4", 16, "L3D1"]]) {
    const { ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, `?goal=${goal}&fresh=1`);
    await page.evaluate(() => document.getElementById("goalClose").click());
    await page.locator("#tray .card").last().click();
    const names = await page.$$eval("#jollyGrid .card__label", (l) => l.map((e) => e.textContent));
    check(names.length === n && names.some((x) => x.includes("3D")) === (n === 16), `jolly, ${goal}: ${n} forms offered (${names})`);
    check((await page.textContent("#pieceName")) === `Jolly · ${first}`, `jolly, ${goal}: it starts as ${first}`);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${goal}.png` });
    await ctx.close();
  }
});

section("tastiera", "Desktop: comandi da tastiera", async () => {
  let ctx, page;
  // Desktop: keyboard controls select, move, rotate and release a piece.
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.click("#goalClose");
  await (await page.$$("#tray .card"))[5].click();
  for (const k of ["ArrowRight", "a", "r"]) await page.keyboard.press(k);
  check(!(await page.getAttribute("#controls", "class")).includes("hidden"), "desktop: a piece is selected and the controls show");
  await page.keyboard.press("Escape");
  await ctx.close();
});

section("annulla", "Annulla mossa: bottone e Ctrl+Z", async () => {
  const { ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, "?goal=Cube4x4x4");
  await page.evaluate(() => document.getElementById("goalClose").click());
  const T = () => page.evaluate(() => window.kuedroTest.piece("T"));
  const same = (a, b) => a.onBoard === b.onBoard && a.rot === b.rot && String(a.pos) === String(b.pos);
  check(await page.isDisabled("#undo"), "undo: at the start there is nothing to undo");
  await (await page.$$("#tray .card"))[1].click(); // the T
  await settle(page);
  const laid = await T();
  await page.keyboard.press("ArrowUp");
  const moved = await T();
  await page.keyboard.press("a");
  check(!same(laid, moved) && !same(moved, await T()), "undo: the piece moved and turned");
  await page.keyboard.press("Control+z");
  check(same(moved, await T()), "undo: Ctrl+Z takes back the turn only");
  await page.click("#undo");
  check(same(laid, await T()) && await page.isVisible("#controls"), "undo: the button takes back the move, the piece still selected");
  // a drag over many cells is one move
  await settle(page);
  const at = await page.evaluate(() => window.kuedroTest.screen("T"));
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y - 220, { steps: 12 });
  await page.mouse.up();
  const dragged = await T();
  check(Math.max(...dragged.pos.map((v, i) => Math.abs(v - laid.pos[i]))) > 1, `undo: a drag of more than one cell (${laid.pos} -> ${dragged.pos})`);
  await page.keyboard.press("Control+z");
  check(same(laid, await T()), "undo: the whole drag goes back at once");
  await page.click("#toTray");
  await page.keyboard.press("Control+z");
  check(same(laid, await T()), "undo: a piece sent to the tray comes back where it was");
  await page.click("#undo");
  check(!(await T()).onBoard && await page.isDisabled("#undo") && !(await page.isVisible("#controls")), "undo: at last back in the tray, nothing left to undo");
  // let go on top of another piece it moves off by itself: undone with the move that put it there
  await page.evaluate(() => window.kuedroTest.layStored(["T"]));
  await (await page.$$("#tray .card"))[1].click();
  await settle(page);
  const before = await T();
  const x = await page.evaluate(() => window.kuedroTest.piece("X"));
  await page.evaluate((p) => window.kuedroTest.put("T", p.pos, p.rot), x);
  await page.keyboard.press("Escape");
  const off = await T();
  check(off.onBoard && !same(off, before) && String(off.pos) !== String(x.pos) && !(await page.isVisible("#controls")), "undo: let go on top of others, the piece moves to a free place");
  await page.keyboard.press("Control+z");
  check(same(before, await T()) && await page.isVisible("#controls"), "undo: one Ctrl+Z goes back to before the move, not on top of the others");
  // the figure finished, then a new game
  await page.evaluate(() => { window.kuedroTest.layStored(["T"]); window.kuedroTest.layStored(); });
  check(await page.isVisible("#solved"), "undo: the figure is finished");
  await page.keyboard.press("Control+z");
  check(!(await page.isVisible("#solved")) && !(await T()).onBoard, "undo: the last piece taken back, «Risolto!» goes away");
  await page.evaluate(() => window.kuedroTest.restart());
  check(await page.isDisabled("#undo"), "undo: a new game starts with nothing to undo");
  await ctx.close();
});

section("volo", "I pezzi volano dalla loro carta del vassoio al posto, e tornano sulla carta", async () => {
  const { ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, "?goal=Cube4x4x4");
  await page.evaluate(() => document.getElementById("goalClose").click());
  await page.waitForSelector("#tray .card", { state: "visible" });
  await settle(page);
  /** Every frame of a piece's flight home, from «Vassoio» or a new game to the pieces at rest. */
  const flightHome = (name, how) => page.evaluate(async ([n, act]) => {
    const t = window.kuedroTest, out = [];
    if (act === "tray") document.getElementById("toTray").click(); else t.restart();
    for (let i = 0; i < 2000; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      out.push(t.offCard(n));
      if (i > 2 && t.settled()) break;
    }
    return out.filter((s) => s.visible);
  }, [name, how]);
  // taken: sampled from the page while the click lands
  await page.evaluate(() => {
    window.flight = [];
    const step = () => { const s = window.kuedroTest.offCard("T"); if (s.visible) window.flight.push(s); if (!window.flightOver) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  const box = await (await page.$$("#tray .card"))[1].boundingBox(); // the T
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await settle(page);
  const out = await page.evaluate(() => { window.flightOver = true; return window.flight; });
  const first = out[0], far = out[out.length - 1];
  check(out.length > 2 && first.px < far.px * 0.7 && first.scale < far.scale && far.scale === 1,
    `flight: a piece taken leaves from its card, small, and grows to its size (${JSON.stringify([first, far])})`);
  const back = await flightHome("T", "tray"), end = back[back.length - 1];
  check(back.length > 2 && back[0].px > end.px && end.px < 40 && end.scale < 0.9, `flight: sent back, it ends on its card (${JSON.stringify([back[0], end])})`);
  check((await page.evaluate(() => window.kuedroTest.offCard("T").inTray && !window.kuedroTest.returning().length)), "flight: then its picture is on the card again");
  // every piece at once: a new game sends them all home
  await page.evaluate(() => window.kuedroTest.layStored(["O"]));
  await settle(page);
  const home = await flightHome("X", "restart");
  check(home.length > 2 && home[home.length - 1].px < 40, "flight: a new game sends the pieces back to their cards");
  await ctx.close();
});

section("mouse", "Desktop: gesti col mouse (trascina carta, sposta, gira, Shift, zone, quarti di giro)", async () => {
  let ctx, page;
  // Desktop with a mouse: "Gesti" by default; a card dragged to the table, the piece dragged and turned.
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  check((await page.evaluate(() => window.kuedroTest.controls())) === "gesti", "desktop: with a mouse the controls are gestures");
  await page.click("#goalClose");
  check(!(await page.isVisible(".pads")), "desktop: no move and turn buttons in gesture mode");
  const card = (await page.$$("#tray .card"))[1];
  const name = "T";
  const box = await card.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 80, { steps: 4 });
  await page.mouse.move(640, 380, { steps: 8 });
  await page.mouse.up();
  check((await page.evaluate((n) => window.kuedroTest.piece(n), name)).onBoard, "desktop: a card dragged to the table puts its piece there");
  // the gestures below are tried on the piece in the figure, in the middle of the screen (laid round the
  // figure it may be under the piece's controls at the bottom)
  await page.evaluate((n) => window.kuedroTest.inFigure(n), name);
  const a = await page.evaluate((n) => window.kuedroTest.piece(n), name);
  {
    // over the piece: the zones show, the middle (move) under the pointer; while dragging, the held point
    // the piece glides to its cell after the card drag: wait until it stands still on screen
    // (a fixed wait is too short on a busy machine)
    await settle(page);
    const m = await page.evaluate((n) => window.kuedroTest.screen(n), name);
    await page.mouse.move(m.x + 2, m.y + 2);
    const z = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.on && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
    check(z.on && z.active === "middle" && !z.held, "desktop: over the piece the move and turn zones show (middle under the pointer)"
      + (z.on && z.active === "middle" ? "" : ` [at ${JSON.stringify(m)}, zones ${JSON.stringify(z)}, piece ${JSON.stringify(await page.evaluate((n) => window.kuedroTest.piece(n), name))}, camera ${JSON.stringify(await page.evaluate(() => window.kuedroTest.cam()))}]`));
    await page.mouse.down();
    await page.mouse.move(m.x + 30, m.y + 2, { steps: 3 });
    const zd = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.on && z.held && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
    await page.mouse.up();
    check(zd.on && !!zd.held, "desktop: while dragging, the point held shows");
    await page.mouse.move(5, 300);
    const off = await page.waitForFunction(() => !window.kuedroTest.zones().on, null, { timeout: 5000 }).then(() => true, () => false);
    check(off, "desktop: away from the pieces the zones go away");
  }
  const ax = await page.evaluate(() => window.kuedroTest.viewAxes());
  const idx = (v) => v.findIndex((x) => x !== 0);
  await settle(page);
  const at = await page.evaluate((n) => window.kuedroTest.screen(n), name);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 160, at.y, { steps: 10 });
  await page.mouse.up();
  const b = await page.evaluate((n) => window.kuedroTest.piece(n), name);
  check(b.pos[idx(ax.right)] !== a.pos[idx(ax.right)] && b.pos[idx(ax.fwd)] === a.pos[idx(ax.fwd)] && b.pos[idx(ax.up)] === a.pos[idx(ax.up)],
    "desktop: a drag to the right moves the piece along the screen's right axis only: " + a.pos + " -> " + b.pos);
  // a circle drawn with the right button turns the piece around the view axis
  await settle(page);
  const at2 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
  const r = 90;
  await page.mouse.move(at2.x + r, at2.y);
  await page.mouse.down({ button: "right" });
  for (let k = 1; k <= 12; k++) await page.mouse.move(at2.x + r * Math.cos((k * Math.PI) / 12), at2.y + r * Math.sin((k * Math.PI) / 12));
  const ringShown = await page.isVisible(".turnring");
  await page.mouse.up({ button: "right" });
  const c = await page.evaluate((n) => window.kuedroTest.piece(n), name);
  check(ringShown && c.rot !== b.rot, "desktop: a circle with the right button turns the piece (with a ring around it)");
  check(!(await page.isVisible(".turnring")), "desktop: the ring goes away on release");
  // Shift + drag: along the view direction
  await settle(page);
  const at3 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
  await page.mouse.move(at3.x, at3.y);
  await page.keyboard.down("Shift");
  await page.mouse.down();
  await page.mouse.move(at3.x, at3.y - 140, { steps: 10 });
  await page.mouse.move(at3.x, at3.y + 140, { steps: 20 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  const d = await page.evaluate((n) => window.kuedroTest.piece(n), name);
  const same = (i) => d.pos[i] === c.pos[i];
  // middle or edge: a point on the piece near its edge, then drags from there turn it by exactly 90 degrees
  const edgePoint = () => page.evaluate((n) => {
    const t = window.kuedroTest, c = t.screen(n), z = t.zone(n, c.x, c.y);
    for (let r = z.r * 0.95; r > z.r * 0.5; r -= 4)
      for (let k = 0; k < 32; k++) {
        const x = c.x + r * Math.cos((k * Math.PI) / 16), y = c.y + r * Math.sin((k * Math.PI) / 16);
        if (t.at(x, y) === n && t.zone(n, x, y).edge) return { x, y, cx: c.x, cy: c.y };
      }
    return null;
  }, name);
  // the angle between two rotations, in quarter turns (from the trace of R1^T R2)
  const quarters = (r1, r2) => page.evaluate(([a, b]) => {
    const R = window.kuedroTest.rotations(), m1 = R[a], m2 = R[b];
    let tr = 0;
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) tr += m1[k * 3 + i] * m2[k * 3 + i];
    return Math.round((Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))) / (Math.PI / 2)) * 100) / 100;
  }, [r1, r2]);
  {
    // from several views the gestures on offer never run too close to each other
    let worst = 0, views = 0;
    for (let k = 0; k < 6; k++) {
      await page.evaluate((t) => window.kuedroTest.view(t), k);
      await settle(page);
      const ep = await edgePoint();
      if (!ep) continue;
      views++;
      const o = await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y), [name, ep.x, ep.y]);
      for (const list of [o.moves, o.turns])
        for (let i = 0; i < list.length; i++)
          for (let j = i + 1; j < list.length; j++) worst = Math.max(worst, Math.abs(list[i].x * list[j].x + list[i].y * list[j].y));
    }
    await page.evaluate(() => window.kuedroTest.view(-1));
    await settle(page);
    check(views >= 4 && worst <= Math.cos((25 * Math.PI) / 180) + 1e-9, `desktop: from ${views} views no two gestures closer than 25 degrees`);
  }
  for (const [what, pick] of [["along the longest path shown", 0], ["along another path shown", 1]]) {
    await settle(page); // the piece glides to its cell: let it settle before aiming at its edge
    const before = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    const ep = await edgePoint();
    if (!ep) { check(false, "desktop: found a point on the edge of the piece"); break; }
    const offered = await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).turns, [name, ep.x, ep.y]);
    const o = offered[Math.min(pick, offered.length - 1)];
    const [ux, uy] = [o.x, o.y];
    await page.mouse.move(ep.x, ep.y);
    await page.mouse.down();
    // the zones are drawn with the next frame: wait for it
    const zEdge = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.active === "edge" && z.held && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
    check(zEdge.active === "edge" && !!zEdge.held, "desktop: taken by the edge, the turn zone lights up and the point held shows");
    const shown = await page.evaluate(() => window.kuedroTest.guide());
    check(shown.length >= 2 && shown.every((c) => c.startsWith("turn")), `desktop: grabbing the edge shows the turns on offer (${shown.length / 2} axes)`);
    await page.mouse.move(ep.x + ux * 150, ep.y + uy * 150, { steps: 12 }); // a long drag: still one turn
    await page.mouse.up();
    check((await page.evaluate(() => window.kuedroTest.guide())).length === 0, "desktop: the turn paths go away on release");
    const after = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    const q = await quarters(before.rot, after.rot);
    check(q === 1 && JSON.stringify(after.pos) === JSON.stringify(before.pos),
      `desktop: a drag from the edge ${what} turns the piece by exactly 90 degrees and does not move it (${q} quarter turns)`);
  }
  {
    // one gesture per press: a quarter turn, then back the same way turns it back (same axis)
    await settle(page);
    const before = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    const ep = await edgePoint();
    const o = ep && (await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).turns, [name, ep.x, ep.y]))[0];
    if (!o) check(false, "desktop: found a point on the edge of the piece");
    else {
      await page.mouse.move(ep.x, ep.y);
      await page.mouse.down();
      await page.mouse.move(ep.x + o.x * 70, ep.y + o.y * 70, { steps: 6 });
      const mid = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      const shown = await page.evaluate(() => window.kuedroTest.guide());
      await page.mouse.move(ep.x - o.x * 10, ep.y - o.y * 10, { steps: 6 });
      await page.mouse.up();
      const after = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      check((await quarters(before.rot, mid.rot)) === 1 && shown.length === 2,
        `desktop: after a turn only that turn stays on offer (${shown.length / 2} axis shown)`);
      check((await quarters(before.rot, after.rot)) === 0 && JSON.stringify(after.pos) === JSON.stringify(before.pos),
        "desktop: in the same press, dragging back turns the piece back");
    }
    {
      // the piece follows the pointer: a short drag tilts it, let go it comes back; so does a short move
      await settle(page);
      const before = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      const ep = await edgePoint();
      const o = (await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).turns, [name, ep.x, ep.y]))[0];
      const lag = (what, min) => page.waitForFunction(([n, what, min]) => { const l = window.kuedroTest.lag(n); return l[what] > min && l; }, [name, what, min], { timeout: 5000 }).then((h) => h.jsonValue(), () => null);
      await page.mouse.move(ep.x, ep.y);
      await page.mouse.down();
      await page.mouse.move(ep.x + o.x * 24, ep.y + o.y * 24, { steps: 4 });
      const tilt = await lag("angle", 20);
      await page.mouse.up();
      await settle(page);
      const after = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      check(!!tilt && tilt.angle < 35 && after.rot === before.rot && (await page.evaluate((n) => window.kuedroTest.lag(n).angle, name)) < 0.5,
        `desktop: a short drag tilts the piece with the pointer, let go it comes back (${tilt?.angle.toFixed(0)} degrees)`);
      const c = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      const m = (await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).moves, [name, c.x, c.y]))[0];
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.move(c.x + m.x * m.len * 0.4, c.y + m.y * m.len * 0.4, { steps: 4 });
      const slid = await lag("dist", 0.3);
      await page.mouse.up();
      await settle(page);
      const end = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      check(!!slid && JSON.stringify(end.pos) === JSON.stringify(before.pos), `desktop: a short move slides the piece with the pointer, let go it comes back (${slid?.dist.toFixed(2)} cells)`);
    }
    // a move: once taken, only its axis until release (forward and back)
    await settle(page);
    const m0 = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    await settle(page);
  const s0 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
    const mv = (await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).moves, [name, s0.x, s0.y]))[0];
    const l = Math.hypot(mv.x, mv.y), u = { x: mv.x / l, y: mv.y / l }, q = { x: -u.y, y: u.x }; // along the move, and across it
    await page.mouse.move(s0.x, s0.y);
    await page.mouse.down();
    await page.mouse.move(s0.x + u.x * 110, s0.y + u.y * 110, { steps: 8 });
    const m1 = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    const p1 = { x: s0.x + u.x * 110 + q.x * 150, y: s0.y + u.y * 110 + q.y * 150 };
    await page.mouse.move(p1.x, p1.y, { steps: 10 }); // across: another move, not taken
    const m2 = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    await page.mouse.move(p1.x - u.x * 110, p1.y - u.y * 110, { steps: 10 }); // back: the same move the other way
    await page.mouse.up();
    const m3 = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    check(JSON.stringify(m1.pos) !== JSON.stringify(m0.pos) && JSON.stringify(m2.pos) === JSON.stringify(m1.pos),
      `desktop: after a move, a drag another way does not move the piece (${m0.pos} -> ${m1.pos} -> ${m2.pos})`);
    check(JSON.stringify(m3.pos) === JSON.stringify(m0.pos), `desktop: in the same press, dragging back moves it back (${m3.pos})`);
  }
  check(!same(idx(ax.fwd)) && same(idx(ax.right)) && same(idx(ax.up)), "desktop: Shift + drag moves the piece in depth only: " + c.pos + " -> " + d.pos);
  {
    // the piece stays active while the cursor is inside its rotation circle, also off the piece itself
    await settle(page);
    const offPoint = () => page.evaluate((n) => {
      const t = window.kuedroTest, c = t.screen(n), z = t.zone(n, c.x, c.y);
      for (let r = z.r * 0.9; r > z.r * 0.5; r -= 3)
        for (let k = 0; k < 48; k++) {
          const x = c.x + r * Math.cos((k * Math.PI) / 24), y = c.y + r * Math.sin((k * Math.PI) / 24);
          if (t.at(x, y) === null) return { x, y };
        }
      return null;
    }, name);
    const off = await offPoint();
    if (!off) check(false, "desktop: found a point inside the circle but off the piece");
    else {
      const s1 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      await page.mouse.move(s1.x, s1.y);
      await page.mouse.move(off.x, off.y, { steps: 6 });
      const zo = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.on && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
      check(zo.on && zo.active === "edge", "desktop: off the piece but inside its circle the zones stay, on the turn ring");
      const held = () => page.evaluate(() => !document.querySelector("#controls").classList.contains("hidden"));
      await page.mouse.down();
      await page.mouse.move(off.x + 12, off.y + 12, { steps: 3 });
      const zh = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.held && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
      await page.mouse.up();
      check(!!zh.held && await held(), "desktop: pressed inside the circle off the piece, the piece is taken (not the view)");
      // a click there, or far from the pieces, lets the piece go; turning the view does not
      await settle(page);
      const off2 = await offPoint();
      await page.mouse.click(off2.x, off2.y);
      check(!(await held()), "desktop: a click off the piece, inside its circle, lets it go");
      await settle(page);
      const s2 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      await page.mouse.click(s2.x, s2.y);
      check(await held(), "desktop: a click on the piece takes it again");
      const far = { x: 200, y: 300 };
      await page.mouse.move(far.x, far.y);
      await page.mouse.down();
      await page.mouse.move(far.x + 60, far.y, { steps: 4 });
      await page.mouse.up();
      check(await held(), "desktop: turning the view keeps the piece selected");
      await page.mouse.click(far.x, far.y);
      check(!(await held()), "desktop: a click on the background lets the piece go");
      // with a piece selected no other one shows its zones or is taken, until it is let go
      await page.evaluate((n) => { for (const q of ["O", "X"]) window.kuedroTest.inFigure(q); }, name);
      await settle(page);
      const s3 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      await page.mouse.click(s3.x, s3.y);
      await settle(page);
      const title = () => page.textContent("#pieceName");
      const mine = await title();
      const otherSpot = () => page.evaluate((n) => {
        // on another piece, out of the selected one's circle
        const t = window.kuedroTest, c = t.screen(n), z = t.zone(n, c.x, c.y);
        for (let x = 200; x < 1100; x += 6) for (let y = 120; y < 600; y += 6) {
          const a = t.at(x, y);
          if (a && a !== n && Math.hypot(x - c.x, y - c.y) > z.r + 4) return { x, y };
        }
        return null;
      }, name);
      const spot = await otherSpot();
      if (!spot) check(false, "desktop: found another piece out of the selected one's circle");
      else {
        await page.mouse.move(spot.x, spot.y);
        await settle(page);
        check(!(await page.evaluate(() => window.kuedroTest.zones().on)), "desktop: with a piece selected no zones on another one");
        await page.mouse.click(spot.x, spot.y);
        await settle(page);
        check((await title()) === mine && !(await page.evaluate(() => window.kuedroTest.zones().on)), "desktop: a click on another piece does not take it, nor show its zones");
        await page.keyboard.press("Escape");
        await settle(page);
        const again = await otherSpot(); // the view moved: the piece's controls went away
        await page.mouse.move(again.x, again.y);
        const shows = await page.waitForFunction(() => window.kuedroTest.zones().on, null, { timeout: 5000 }).then(() => true, () => false);
        check(shows, "desktop: the first let go, the other piece shows its zones");
      }
    }
  }
  {
    // the circle has one size: any piece, any zoom
    const radii = [];
    for (const n of ["O", "L"]) {
      await page.evaluate((n) => window.kuedroTest.inFigure(n), n);
      await settle(page);
      radii.push(await page.evaluate((n) => window.kuedroTest.zone(n, 0, 0).r, n));
    }
    await page.click("#zoomOut");
    await settle(page);
    radii.push(await page.evaluate(() => window.kuedroTest.zone("L", 0, 0).r));
    check(new Set(radii).size === 1 && radii[0] >= 84, `desktop: the move and turn zones keep one size for every piece and zoom (${radii})`);
  }
  await ctx.close();
  {
    // a piece on top of another: the shared cells show; let go, it moves to a free place
    ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
    await page.click("#goalClose");
    await page.evaluate(() => window.kuedroTest.inFigure("O"));
    await page.click("#tray .card >> nth=0");
    await page.evaluate(() => { const t = window.kuedroTest, o = t.piece("O"); t.put("X", o.pos, t.piece("X").rot); });
    const on = await page.evaluate(() => window.kuedroTest.overlaps());
    const chip = await page.textContent("#pieceStatus");
    check(on.shown && on.cells > 0 && chip === "sopra O", `overlap: the shared cells show and the status names the piece below (${on.cells}, ${chip})`);
    await page.keyboard.press("Escape");
    const off = await page.evaluate(() => ({ ...window.kuedroTest.overlaps(), onBoard: window.kuedroTest.piece("X").onBoard }));
    check(!off.shown && off.cells === 0 && off.onBoard, "overlap: let go, the piece goes to a free place on the board");
    await ctx.close();
  }
  // «Salta le rotazioni inutili»: on a flat figure a piece never stands up; switched off, every quarter turn
  for (const [query, flat] of [["?goal=Square8x8", true], ["?goal=Square8x8&skipTurns=0", false]]) {
    ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, query));
    if (await page.isVisible("#goalClose")) await page.click("#goalClose");
    await page.click("#tray .card >> nth=9");
    const n = await page.evaluate(() => { window.kuedroTest.inFigure("L"); return "L"; });
    await settle(page);
    const at = await page.evaluate((n) => window.kuedroTest.screen(n), n);
    await page.mouse.click(at.x, at.y);
    const rows = () => page.evaluate((n) => { const { rot } = window.kuedroTest.piece(n); return { rot, up: window.kuedroTest.rotations()[rot].slice(3, 6).join() }; }, n);
    const before = await rows();
    await page.keyboard.press("r");
    const after = await rows();
    // lying down again: the same axis is up, the other way round
    const turnedOver = after.up === before.up.split(",").map((v) => String(-v)).join();
    check(after.rot !== before.rot && turnedOver === flat, `desktop: on a flat figure a tilt ${flat ? "turns the piece over" : "stands the piece up with skipTurns=0"} (${before.up} -> ${after.up})`);
    await ctx.close();
  }
});

section("impostazioni", "Impostazioni ⚙: ombre, sfondo, aiuti, sensibilità, Ripristina, parametri URL", async () => {
  let ctx, page;
  // Settings (⚙): shadows, hint levels, sensitivity; kept across visits.
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.click("#goalClose");
  // a piece selected, then the menu open: the input goes to the menu
  await (await page.$$("#tray .card"))[0].click();
  const p0 = await page.evaluate(() => window.kuedroTest.piece("X"));
  await page.click("#settingsBtn");
  check(await page.isVisible("#settingsPanel") && !(await page.isVisible("#goalPanel")), "settings: the gear opens the settings panel");
  {
    const sl = await page.$("#setSens");
    await sl.scrollIntoViewIfNeeded();
    const bb = await sl.boundingBox();
    await page.mouse.click(bb.x + bb.width * 0.95, bb.y + bb.height / 2); // the mouse on the slider: the slider moves
    const v = Number(await page.inputValue("#setSens"));
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    const p1 = await page.evaluate(() => window.kuedroTest.piece("X"));
    check(v > 1.5 && JSON.stringify(p1.pos) === JSON.stringify(p0.pos) && JSON.stringify(p1.rot) === JSON.stringify(p0.rot),
      `settings: with the menu open the mouse and keys work the menu, not the piece (slider ${v}, piece ${p0.pos} -> ${p1.pos})`);
    await page.click("#settingsClose");
    await page.click("#settingsBtn");
    await page.mouse.click(1150, 500); // on the scene, beside the panel
    const stillThere = await page.evaluate(() => window.kuedroTest.piece("X"));
    check(!(await page.isVisible("#settingsPanel")) && JSON.stringify(stillThere.pos) === JSON.stringify(p0.pos), "settings: a click on the scene only closes the menu");
    await page.click("#settingsBtn");
    await page.keyboard.press("Escape");
    check(!(await page.isVisible("#settingsPanel")), "settings: Esc closes the menu");
    await page.click("#settingsBtn");
    await page.click("#setReset");
  }
  check(await page.isVisible("#colorPick") && await page.isVisible("#ctlGestures"), "settings: colour and controls are in the settings panel");
  let st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.shadows && st.shadowMap && st.floor && st.hints === 2, "settings: shadows on and hints on 'Posizione' by default");
  const fd = await page.evaluate(() => window.kuedroTest.floorDepth());
  check(!fd.depthWrite && fd.renderOrder < 0, "settings: the shadow floor does not cut the pieces that go below level 0 (" + JSON.stringify(fd) + ")");
  await page.click("#setShadows");
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(!st.shadows && !st.shadowMap && !st.floor, "settings: shadows off turns the shadow map and the floor off");
  check(st.clear === "#ece0c8", "settings: the default background is beige (" + st.clear + ")");
  await page.click('#bgSwatches [data-bg="#c9d4e0"]');
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.clear === "#c9d4e0" && st.bg === "#c9d4e0", "settings: a background swatch changes the background (" + st.clear + ")");
  await page.$eval("#bgPick", (el) => { el.value = "#336699"; el.dispatchEvent(new Event("change")); });
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.clear === "#336699", "settings: the background picker works on change too (" + st.clear + ")");
  await page.click("#bgDefault");
  // «Luce»: intensity and colour, on the board and on the cards' pictures
  const lamps = () => page.evaluate(() => window.kuedroTest.lamps());
  const lit0 = await lamps();
  await page.fill("#setLight", "150");
  await page.$eval("#lightPick", (el) => { el.value = "#ffcc88"; el.dispatchEvent(new Event("input")); });
  const lit = await lamps();
  check(lit.every((l, i) => Math.abs(l.intensity / lit0[i].intensity - 1.5) < 0.001 && l.color === "#ffcc88") && (await page.textContent("#setLightOut")) === "150%",
    `settings: the light stronger and coloured, on the board and on the cards (${JSON.stringify(lit)})`);
  await page.click("#lightDefault");
  check((await lamps()).every((l) => l.color === "#ffffff"), "settings: «Bianca» gives the white light back");
  // the Kuedro logo printed on the square piece
  const logo = () => page.evaluate(() => window.kuedroTest.logoColor());
  const pickLogo = (c) => page.$eval("#logoPick", (el, v) => { el.value = v; el.dispatchEvent(new Event("input")); }, c);
  const gold = await logo();
  await pickLogo("#2244cc");
  check(gold === "#dba34d" && (await logo()) === "#2244cc", `settings: the logo on the square piece changes colour (${gold}, ${await logo()})`);
  await page.click("#logoDefault");
  check((await logo()) === gold, "settings: «Oro» gives the gold logo back");
  await pickLogo("#2244cc");
  await page.click("#setHelp");
  await page.click("#settingsClose");
  await (await page.$$("#tray .card"))[1].click();
  check(await page.isVisible("#controls") && !(await page.isVisible(".gesturehelp")), "settings: the gesture instructions can be turned off");
  await page.click("#settingsBtn");
  await page.click("#setHelp");
  await page.click("#settingsClose");
  check(await page.isVisible(".gesturehelp"), "settings: and back on");
  await page.click("#settingsBtn");
  await page.fill("#setSens", "2");
  await page.dispatchEvent("#setSens", "input");
  await page.click('#setHints [data-level="0"]');
  check(!(await page.isVisible("#hint")), "settings: hints 'Nessuno' hides Aiuto");
  await page.evaluate(() => sessionStorage.clear()); // the settings kept, the pieces not (the hints below start from an empty board)
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.light === 150 && Math.abs((await lamps())[0].intensity / lit0[0].intensity - 1.5) < 0.001, "settings: the light kept after a reload");
  check((await logo()) === "#2244cc", "settings: the logo's colour kept after a reload");
  check(!st.shadows && !st.shadowMap && st.sens === 2 && st.hints === 0 && !(await page.isVisible("#hint")), "settings: kept after a reload");
  if (await page.isVisible("#goalClose")) await page.click("#goalClose"); // the pieces of the session are back: no picker
  await page.click("#settingsBtn");
  await page.click('#setHints [data-level="1"]');
  await page.click("#settingsClose");
  let n = await page.evaluate(() => window.kuedroTest.hintCount());
  await page.click("#hint");
  await page.waitForFunction((k) => window.kuedroTest.hintCount() > k, n, { timeout: 15000 });
  check(!(await page.evaluate(() => window.kuedroTest.hint())) && (await page.textContent("#progress")).trim().startsWith("0"),
    "settings: hints 'Pezzo' names a piece without showing a place or moving it");
  await page.click("#settingsBtn");
  await page.click('#setHints [data-level="3"]');
  await page.click("#settingsClose");
  n = await page.evaluate(() => window.kuedroTest.hintCount());
  await page.click("#hint");
  await page.waitForFunction((k) => window.kuedroTest.hintCount() > k, n, { timeout: 15000 });
  await page.waitForTimeout(200);
  check((await page.textContent("#progress")).trim().startsWith("1 "), "settings: hints 'Metti' puts the piece in place: " + (await page.textContent("#progress")).trim());
  await page.click("#settingsBtn");
  await page.click("#setReset");
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(JSON.stringify(await lamps()) === JSON.stringify(lit0), "settings: Ripristina brings the light back");
  check((await logo()) === gold, "settings: Ripristina brings the gold logo back");
  check(st.shadows && st.shadowMap && st.sens === 1 && st.hints === 2 && await page.isVisible("#hint"), "settings: Ripristina brings the defaults back");
  await ctx.close();
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.goto(url + "?advanced=1&goal=Square8x8&shadows=0&hints=3&light=999&lightColor=88aaff&logoColor=fff");
  await page.waitForSelector("#tray .card", { state: "attached" });
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.light === 200 && (await page.evaluate(() => window.kuedroTest.lamps()))[0].color === "#88aaff", "settings: ?light= (within its limits) and ?lightColor= in the address");
  check((await page.evaluate(() => window.kuedroTest.logoColor())) === "#ffffff", "settings: ?logoColor= in the address");
  check(!st.shadowMap && st.hints === 3, "settings: ?shadows=0&hints=3 in the address win");
  await ctx.close();
});

section("foto", "Da una foto: schema piatto, angoli a mano, celle, Controlla, Risolto", async () => {
  let ctx, page;
  // A photo of a half-done real board: a picture is made in the page (a pale box, some cells red, a
  // little uneven, seen slightly in perspective), its corners marked, then the pieces laid out.
  const sol = goalsJson.find((g) => g.name === "Square8x8").solution;
  const want = ["X", "T", "U", "W", "V"].flatMap((n) => sol[n]).map((c) => c.join()).sort();
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.goto(url + "?advanced=1&goal=Square8x8");
  await page.waitForSelector("#tray .card", { state: "attached" });
  await page.click("#goalBtn");
  check(await page.isVisible("#photoBtn"), "photo: the figure panel offers «Da una foto»");
  const corners = [[150, 90], [690, 120], [720, 640], [110, 610]];
  const dataUrl = await page.evaluate(([cells, q]) => {
    const cv = document.createElement("canvas");
    cv.width = 820; cv.height = 720;
    const g = cv.getContext("2d");
    g.fillStyle = "#6d6a62"; g.fillRect(0, 0, 820, 720); // the table
    // bilinear map of the unit square on the four corners (near enough to a photo for the test)
    const P = (u, v) => [0, 1].map((i) => (1 - u) * (1 - v) * q[0][i] + u * (1 - v) * q[1][i] + u * v * q[2][i] + (1 - u) * v * q[3][i]);
    const quad = (u0, v0, u1, v1, col) => {
      g.beginPath(); g.moveTo(...P(u0, v0)); g.lineTo(...P(u1, v0)); g.lineTo(...P(u1, v1)); g.lineTo(...P(u0, v1)); g.closePath();
      g.fillStyle = col; g.fill();
    };
    quad(0, 0, 1, 1, "#e6d9bd"); // the box bottom
    const on = new Set(cells);
    let n = 0;
    for (let x = 0; x < 8; x++)
      for (let z = 0; z < 8; z++) {
        const shade = 0.85 + 0.15 * ((n++ * 37) % 10) / 10;
        if (on.has([x, 0, z].join())) quad(x / 8 + 0.004, z / 8 + 0.004, (x + 1) / 8 - 0.004, (z + 1) / 8 - 0.004, `rgb(${Math.round(205 * shade)},${Math.round(40 * shade)},${Math.round(45 * shade)})`);
        g.strokeStyle = "rgba(90,70,50,.5)"; g.beginPath(); g.moveTo(...P(x / 8, 0)); g.lineTo(...P(x / 8, 1)); g.stroke();
      }
    return cv.toDataURL("image/png");
  }, [want, corners]);
  await page.click("#photoBtn");
  check(await page.isVisible("#photoPanel"), "photo: the photo panel opens");
  await page.evaluate((u) => window.kuedroTest.photo.load(u), dataUrl);
  await page.evaluate((c) => window.kuedroTest.photo.corners(c), corners);
  const got = await page.evaluate(() => window.kuedroTest.photo.filled());
  check(JSON.stringify(got) === JSON.stringify(want), `photo: the cells with a piece are found (${got.length} of ${want.length})`);
  // a tap on a cell turns it off, another turns it back on
  const at = await page.evaluate((q) => {
    const r = document.getElementById("photoCanvas").getBoundingClientRect(), k = r.width / 820;
    const u = 6.5 / 8, v = 6.5 / 8; // an empty cell, away from the corner handles
    const x = (1 - u) * (1 - v) * q[0][0] + u * (1 - v) * q[1][0] + u * v * q[2][0] + (1 - u) * v * q[3][0];
    const y = (1 - u) * (1 - v) * q[0][1] + u * (1 - v) * q[1][1] + u * v * q[2][1] + (1 - u) * v * q[3][1];
    return { x: r.left + x * k, y: r.top + y * k };
  }, corners);
  await page.mouse.click(at.x, at.y);
  const plus = await page.evaluate(() => window.kuedroTest.photo.filled().length);
  await page.mouse.click(at.x, at.y);
  const back = await page.evaluate(() => window.kuedroTest.photo.filled().length);
  check(plus === want.length + 1 && back === want.length, `photo: a tap on a cell corrects it (${want.length} → ${plus} → ${back})`);
  await page.click("#photoBuild");
  await page.waitForFunction(() => ["yes", "no", "unknown", "cells"].includes(window.kuedroTest.photo.verdict()), null, { timeout: 30000 });
  const verdict = await page.evaluate(() => window.kuedroTest.photo.verdict());
  const placed = await page.evaluate(() => window.kuedroTest.photo.placed());
  check(verdict === "yes", "photo: «Controlla» finds a whole solution that keeps the pieces of the photo (" + verdict + ")");
  check(JSON.stringify(placed) === JSON.stringify(want) && (await page.isVisible("#photoPanel")),
    `photo: the pieces are laid on exactly the cells of the photo (${placed.length} cells), the answer in the panel`);
  await page.click("#goalBtn");
  check(await page.isHidden("#photoPanel") && await page.isEnabled("#goalPlay") && /Dalle foto: 5 pezzi/.test(await page.textContent("#goalImported")), "photo: recognised, «Gioca» of the figure menu is on");
  await page.click("#photoBtn");
  await page.click("#photoPlay");
  check(!(await page.isVisible("#photoPanel")) && !(await page.isVisible("#goalPanel")), "photo: «Gioca con questi pezzi» closes the menus and starts the game");
  check((await page.textContent("#progress")).trim().startsWith("5 "), "photo: 5 pieces on the board: " + (await page.textContent("#progress")).trim());
  await page.click("#goalBtn");
  await page.click("#photoBtn");
  await page.click("#photoSolve");
  check((await page.textContent("#progress")).trim().startsWith("13 "), "photo: «Mostra la soluzione» completes the figure: " + (await page.textContent("#progress")).trim());
  // the «Risolto!» box closes and the finished figure stays
  await page.waitForSelector("#solved:not(.hidden)");
  await page.click("#solvedClose");
  check(!(await page.isVisible("#solved")) && (await page.textContent("#progress")).trim().startsWith("13 "),
    "solved: «Chiudi» hides the box and keeps the solution on the board");
  // a cell alone: no piece covers it
  await page.evaluate(() => window.kuedroTest.restart());
  await page.click("#goalBtn");
  await page.click("#photoBtn");
  await page.evaluate(() => window.kuedroTest.photo.setFilled(["3,0,3"]));
  await page.click("#photoBuild");
  await page.waitForFunction(() => ["yes", "no", "unknown", "cells"].includes(window.kuedroTest.photo.verdict()), null, { timeout: 30000 });
  check((await page.evaluate(() => window.kuedroTest.photo.verdict())) === "cells", "photo: cells no piece can cover are told apart");
  check(await page.isDisabled("#photoPlay"), "photo: nothing recognised, «Gioca con questi pezzi» is off");
  await page.click("#photoChangeGoal");
  check(await page.isDisabled("#goalPlay"), "photo: and so is «Gioca» of the figure menu");
  await ctx.close();
});

section("sfida", "Sfida / «Soluzione da giocare»: dialogo, pezzi già messi, jolly, conteggio dal database", async () => {
  let ctx, page;
  // a figure of the game itself: its solutions come with it, the database is never asked
  {
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 } }));
    const asked = [];
    await page.route(DB, fakeDb(goalsJson, { log: asked }));
    await page.goto(url + "?advanced=1&goal=RockHorns&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await page.click("#goalBtn");
    await page.click("#chStart");
    await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return p.open && !p.busy && p.solution; }, null, { timeout: 10000 });
    const total = await page.textContent("#pvTotal"), info = await page.textContent("#pvInfo");
    check(total === "di 162" && !/database/i.test(info) && !asked.some((q) => q.includes("RockHorns")), `challenge: the rock horns with their 162 solutions, no database (${total}; ${info})`);
    check((await page.textContent("#pvSource")) === "Soluzioni esistenti: 162 · origine dati: file del gioco" && await page.isHidden("#pvSearch"), `challenge: the number and its origin, the file (${await page.textContent("#pvSource")})`);
    // the same figure on the server: its solutions there win over the file's
    const code = encodeFigure(goalsJson.find((g) => g.name === "RockHorns").cells);
    const text = await page.evaluate(() => Object.keys(window.kuedroTest.preview().solution).length);
    check(text === 13, "challenge: the file's solution is whole");
    const { decodeFigure } = await import("../js/figures.js"), horns = goalsJson.find((g) => g.name === "RockHorns");
    const at = new Map(horns.cells.map((c, i) => [c.join(), i]));
    const kept = horns.layouts.slice(0, 5).map((l) => decodeFigure(code).map((c) => l[at.get(c.join())]).join(""));
    const first = { [code]: new Set(kept) };
    await page.unroute(DB);
    await page.route(DB, fakeDb(goalsJson, { log: asked, first }));
    await page.unroute(FIGURES);
    await page.route(FIGURES, fakeFigures([{ code, title: "Rock" }], {}, first, { [code]: { parts: [{ part: 0, share: 1, done: true, nodes: 9, worker: "" }, { part: 1, share: 0, done: false, nodes: 0, worker: "" }] } }));
    await page.goto(url + "?admin=1&goal=RockHorns&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await page.click("#chStart");
    await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return !p.busy && p.source === "db" && p.solution; }, null, { timeout: 10000 });
    check((await page.textContent("#pvSource")) === "Soluzioni esistenti: 5 · origine dati: database" && (await page.textContent("#pvTotal")) === "di 5 nel database", `challenge: a figure of the file that is in the database too: the database's (${await page.textContent("#pvSource")})`);
    await page.waitForFunction(() => /non completata \(esplorato 50%\)/.test(document.getElementById("pvSearch").textContent), null, { timeout: 10000 });
    check(true, "challenge: ?admin=1 tells whether the search is complete");
    await page.goto(url + "?goal=RockHorns&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await page.click("#chStart");
    await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return !p.busy && p.solution; }, null, { timeout: 10000 });
    check(await page.isHidden("#pvSearch"), "challenge: the simple game does not, unless its setting is on");
    await page.goto(url + "?goal=RockHorns&shadows=0&searchDone=1");
    await page.waitForSelector("#tray .card", { state: "attached" });
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await page.click("#chStart");
    check(await page.waitForFunction(() => /non completata/.test(document.getElementById("pvSearch").textContent), null, { timeout: 10000 }).then(() => true, () => false), "challenge: with the setting searchDone it does");
    await page.click("#pvPlay");
    check(!(await page.isVisible("#previewPanel")), "challenge: the rock horns' solution is played");
    await ctx.close();
  }
  // A challenge: the dialog shows the database's solution to play, its number and the pieces laid; the jolly kept to its form
  {
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 }, hasTouch: true }));
    // a database of 4 solutions of the cube: the saved one turned by quarter turns around the vertical
    const cubeGoal = goalsJson.find((g) => g.name === "Cube4x4x4");
    const turn = (c) => [3 - c[2], c[1], c[0]];
    const four = [cubeGoal.solution];
    for (let k = 1; k < 4; k++) four.push(Object.fromEntries(Object.entries(four[k - 1]).map(([n, cs]) => [n, cs.map(turn)])));
    const asked = [];
    await page.route(DB, fakeDb([{ ...cubeGoal, stored: four }], { log: asked }));
    // the same solution whatever the order of the pieces and of their cells
    const same = (a, b) => !!a && !!b && Object.keys(a).length === Object.keys(b).length
      && Object.entries(a).every(([n, cs]) => b[n] && cs.map(String).sort().join("|") === b[n].map(String).sort().join("|"));
    await page.goto(url + "?advanced=1&goal=Cube4x4x4&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await page.click("#goalBtn");
    check((await page.textContent("#chInfo")).includes("database"), "challenge: offered in the figures menu, on the database's solutions");
    await page.click("#chStart");
    const ready = () => page.waitForFunction(() => window.kuedroTest.preview().open && !window.kuedroTest.preview().busy && window.kuedroTest.preview().solution, null, { timeout: 10000 });
    await ready();
    let pv = await page.evaluate(() => window.kuedroTest.preview());
    check(pv.source === "db" && pv.total === 4 && (await page.textContent("#pvTotal")).includes("di 4"), `challenge: the dialog counts the database's solutions (${pv.total})`);
    check((await page.textContent("#pvSource")) === "Soluzioni esistenti: 4 · origine dati: database", "challenge: the database's number, not the file's 676.602");
    // the solution chosen by its number
    await page.fill("#pvIndex", "3");
    await page.press("#pvIndex", "Enter");
    await page.waitForFunction(() => window.kuedroTest.preview().index === 2 && !window.kuedroTest.preview().busy, null, { timeout: 10000 });
    pv = await page.evaluate(() => window.kuedroTest.preview());
    check(same(pv.solution, four[2]) && asked.includes("SELECT * FROM solutions WHERE goal='Cube4x4x4' LIMIT 2,1"), "challenge: solution n. 3 asked to the database and shown");
    await page.click("#pvNext");
    await page.waitForFunction(() => window.kuedroTest.preview().index === 3 && !window.kuedroTest.preview().busy, null, { timeout: 10000 });
    check((await page.inputValue("#pvIndex")) === "4", "challenge: ▶ goes to the next solution");
    while (+(await page.textContent("#pvCount")) > 10) await page.click("#pvLess");
    while (+(await page.textContent("#pvCount")) < 10) await page.click("#pvMore");
    let laid = (await page.evaluate(() => window.kuedroTest.preview().laid));
    check(laid.length === 10 && !laid.includes("Jolly") && (await page.textContent("#pvInfo")).includes("Da trovare"), `challenge: 10 pieces laid in the preview, 3 to find (${laid.join(",")})`);
    {
      const jf = await page.evaluate(() => window.kuedroTest.preview().jollyForm);
      const info = await page.textContent("#pvJollyInfo");
      check(jf != null && (await page.isVisible("#pvJollyCard")) && info.includes(`(${jf + 1} di 16)`), `challenge: the dialog shows the jolly form of the solution (${info})`);
      for (let i = 0; i < 3; i++) await page.click("#pvMore");
      for (let k = 0; k < 4; k++) {
        await page.click("#pvLess");
        const l = await page.evaluate(() => window.kuedroTest.preview().laid);
        if (l.includes("Jolly")) check(false, `challenge: the jolly laid with only ${l.length} pieces`);
        await page.click("#pvShuffle");
        await page.click("#pvMore");
      }
      check(+(await page.textContent("#pvCount")) === 13 && (await page.textContent("#pvInfo")).includes("Tutti i 13")
        && (await page.evaluate(() => window.kuedroTest.preview().laid)).includes("Jolly"), "challenge: up to all 13 pieces laid, the jolly last");
      for (let i = 0; i < 3; i++) await page.click("#pvLess");
      laid = await page.evaluate(() => window.kuedroTest.preview().laid); // shuffled above
    }
    if (!(await page.evaluate(() => document.getElementById("pvJolly").classList.contains("btn--on")))) await page.click("#pvJolly");
    await page.click("#pvPlay");
    await page.waitForFunction(() => window.kuedroTest.challenge().on, null, { timeout: 10000 });
    const ch = await page.evaluate(() => window.kuedroTest.challenge());
    const progress = (await page.textContent("#progress")).trim();
    const onBoard = await page.evaluate(() => ["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O", "Jolly"].filter((n) => window.kuedroTest.piece(n).onBoard).sort());
    check(progress.startsWith("10 / 13") && (await page.isHidden("#previewPanel")) && same(ch.solution, four[3]) && JSON.stringify(onBoard) === JSON.stringify(laid),
      `challenge: the solution of the dialog with the pieces it showed laid (${progress})`);
    check(JSON.stringify(await page.evaluate(() => window.kuedroTest.locked())) === JSON.stringify(laid), "challenge: the pieces laid are locked");
    check((await page.evaluate(() => window.kuedroTest.flying())) > 0, "challenge: the pieces laid fly to their places");
    // the flight takes about 55 frames however slow they are (a frame counts 50 ms at most): on a busy
    // machine, 3 sections at a time without a graphics card, that can be more than 15 s
    await page.waitForFunction(() => window.kuedroTest.flying() === 0, null, { timeout: 60000 });
    check(true, "challenge: the flight ends with every piece in place");
    {
      // a locked piece cannot be taken: neither from the board nor from its card
      const name = laid[0];
      const at = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      const under = await page.evaluate(([x, y]) => window.kuedroTest.at(x, y), [at.x, at.y]);
      check(under !== name, `challenge: a locked piece is not picked on the board (${name}, found ${under})`);
      const before = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      const idx = ["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O", "Jolly"].indexOf(name);
      await (await page.$$("#tray .card"))[idx].click();
      check(await page.isHidden("#controls") && (await page.textContent("#toast")).includes("fisso")
        && JSON.stringify(await page.evaluate((n) => window.kuedroTest.piece(n), name)) === JSON.stringify(before), "challenge: its card says it is fixed and leaves it");
    }
    check(ch.where.includes("n. 4 di 4 del database"), `challenge: told which solution of the database (${ch.where})`);
    check(Array.isArray(ch.allowed) && ch.allowed.length === 1 && ch.allowed[0] === ch.jollyForm, `challenge: the jolly keeps only the form of the solution (${JSON.stringify(ch.allowed)})`);
    await page.waitForFunction(() => /Soluzioni nel database: 1$/.test(document.getElementById("solCount").textContent), null, { timeout: 10000 });
    check(asked.some((q) => q.startsWith("SELECT COUNT(*) AS n FROM solutions WHERE goal='Cube4x4x4' AND hash_")), "challenge: the database counts the solutions with the pieces laid: 1");
    await solveWithHints(page);
    check(await page.isVisible("#solved"), "challenge: solved with the hints");
    {
      // finished: again with the same pieces laid, with some fewer, or from the empty figure
      const text = async (id) => (await page.textContent(id)).trim();
      const locked = () => page.evaluate(() => window.kuedroTest.locked());
      check((await page.isVisible("#againAsk")) && (await text("#againSame")) === "Con gli stessi 10 pezzi" && (await text("#againFewer")) === "Con 1 pezzo in meno"
        && (await text("#again")) === "Da vuoto", "again: «Risolto!» asks how to start again");
      const where = () => page.evaluate((names) => JSON.stringify(names.map((n) => window.kuedroTest.piece(n))), laid);
      const before = await where();
      await page.click("#againSame");
      check((await page.isHidden("#solved")) && (await text("#progress")).startsWith("10 / 13") && JSON.stringify(await locked()) === JSON.stringify(laid) && (await where()) === before,
        "again: the same pieces laid in the same places, locked");
      await page.reload();
      await page.waitForFunction(() => window.kuedroTest?.start().length === 10, null, { timeout: 15000 });
      await solveWithHints(page);
      check((await text("#againSame")) === "Con gli stessi 10 pezzi", "again: the start is remembered after a reload");
      await page.click("#againMore");
      await page.click("#againMore");
      check((await text("#againFewer")) === "Con 3 pezzi in meno", "again: − and + choose how many fewer");
      await page.click("#againFewer");
      const left = await locked();
      check(left.length === 7 && left.every((n) => laid.includes(n)) && (await text("#progress")).startsWith("7 / 13") && (await page.evaluate(() => window.kuedroTest.challenge().on)),
        `again: 3 pieces fewer, the same solution (${left.join(",")})`);
      await solveWithHints(page);
      check((await text("#againSame")) === "Con gli stessi 7 pezzi", "again: the next time it starts from the 7 pieces");
      await page.click("#again");
      check((await text("#progress")).startsWith("0") && !(await locked()).length && !(await page.evaluate(() => window.kuedroTest.challenge().on)), "again: «Da vuoto» empties the figure and ends the challenge");
    }
    await page.click("#goalBtn");
    await page.click("#chStart");
    await ready();
    // solution n. 2, never the saved one (n. 1): its count, kept by the page, would hide «non raggiungibile» below
    await page.fill("#pvIndex", "2");
    await page.press("#pvIndex", "Enter");
    await page.waitForFunction(() => window.kuedroTest.preview().index === 1 && !window.kuedroTest.preview().busy, null, { timeout: 10000 });
    await page.click("#pvPlay"); // a challenge going on, for the jolly option
    await page.click("#goalBtn");
    await page.click("#chStart");
    await page.click("#pvJolly");
    check((await page.evaluate(() => window.kuedroTest.challenge().allowed)) === null, "challenge: the jolly option off gives back every form");
    await page.click("#pvClose");
    await page.evaluate(() => window.kuedroTest.restart());
    check(!(await page.evaluate(() => window.kuedroTest.challenge().on)), "challenge: a new game ends it");
    // the server answering nothing of use: the solution saved with the game
    await page.unroute(DB);
    await page.route(DB, (route) => route.fulfill({ status: 200, contentType: "text/plain", headers: { "Access-Control-Allow-Origin": "*" }, body: "not now" }));
    await page.click("#goalBtn");
    await page.click("#chStart");
    await page.click("#pvRandom"); // the solution shown came from the database before: another one asked
    await page.waitForFunction(() => window.kuedroTest.preview().source === "saved" && !window.kuedroTest.preview().busy, null, { timeout: 15000 });
    check((await page.textContent("#pvInfo")).includes("non raggiungibile"), "challenge: with no database the dialog says so");
    check(/^Soluzioni esistenti: 4 · origine dati: cache \(letta dal database il /.test(await page.textContent("#pvSource")), `challenge: with no database the number of its last answer (${await page.textContent("#pvSource")})`);
    await page.click("#pvPlay");
    await page.waitForFunction(() => window.kuedroTest.challenge().on, null, { timeout: 15000 });
    const ch3 = await page.evaluate(() => window.kuedroTest.challenge());
    check(ch3.where.includes("salvata") && JSON.stringify(ch3.solution) === JSON.stringify(cubeGoal.solution), `challenge: with no database, the saved solution (${ch3.where})`);
    await page.waitForFunction(() => /non raggiungibile/.test(document.getElementById("solCount").textContent), null, { timeout: 15000 });
    check(true, "challenge: with no database the count says so: " + (await page.textContent("#solCount")));
    await ctx.close();
  }
});

section("profili", "Schermo (zoom, 0 / 13, caselle vuote), figure al centro, admin e profili (profile=)", async () => {
  let ctx, page;
  // the Kuedro logo: under the figure menu where the menu reaches the top bar (a short screen), shown again once it closes
  ({ ctx, page } = await open({ viewport: { width: 700, height: 330 } }));
  const logoShown = () => page.isVisible("#brandLogo img");
  check(await page.isVisible("#goalPanel") && !(await logoShown()), "logo: hidden under the figure menu on a short screen");
  check(/^v\d/.test(await page.textContent("#version")), "logo: the version is written under the logo (" + (await page.textContent("#version")) + ")");
  await page.click("#goalClose");
  await page.waitForFunction(() => !document.querySelector("#brandLogo").classList.contains("logo--covered"), null, { timeout: 3000 }).catch(() => {});
  check(await logoShown(), "logo: back once the menu closes");
  check(await page.isVisible("#wip"), "work in progress sticker: shown beside the logo");
  await ctx.close();
  // the sticker covers nothing of the top bar, on small phones too
  for (const [width, height] of [[320, 568], [390, 844], [667, 375], [1100, 760]]) {
    ({ ctx, page } = await open({ viewport: { width, height } }, "?goal=Square8x8"));
    if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
    await page.waitForFunction(() => !document.querySelector("#wip").classList.contains("wip--covered"), null, { timeout: 3000 }).catch(() => {});
    const under = await page.evaluate(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect(), w = box("wip");
      return ["version", "goalBtn", "progress", "undo", "hint", "settingsBtn", "zoomIn", "zoomOut", "solCount"].filter((id) => {
        const r = box(id);
        return r.width && r.left < w.right && r.right > w.left && r.top < w.bottom && r.bottom > w.top;
      });
    });
    check(await page.isVisible("#wip") && !under.length, `work in progress sticker: covers nothing at ${width}x${height} (${under.join(", ")})`);
    await ctx.close();
  }
  ({ ctx, page } = await open({ viewport: { width: 412, height: 915 } }));
  check(await page.isVisible("#goalPanel") && (await logoShown()), "logo: stays where the figure menu does not reach it (phone)");
  await ctx.close();
  ({ ctx, page } = await open({ viewport: { width: 1100, height: 760 } }, "?goal=Cube4x4x4&shadows=0"));
  if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
  // «Intelligente»: the zoom buttons go once the wheel zooms
  check(await page.isVisible("#zoomIn"), "screen: the zoom buttons show at first («Intelligente»)");
  await page.mouse.move(550, 380);
  await page.mouse.wheel(0, 200);
  await page.waitForFunction(() => document.body.classList.contains("nozoom"), null, { timeout: 3000 }).catch(() => {});
  check(!(await page.isVisible("#zoomIn")) && (await page.isVisible("#viewReset")), "screen: after the wheel the zoom buttons hide (⌂ stays)");
  const seg = (id, v) => page.click(`#${id} [data-v="${v}"]`);
  await page.click("#settingsBtn");
  await seg("setZoomBtns", "show");
  await page.click("#settingsClose");
  check(await page.isVisible("#zoomIn"), "screen: «Mostra» brings the zoom buttons back");
  check(!(await page.isVisible("#clear")) && !(await page.isVisible("#progress")), "screen: no «Svuota», «0 / 13» hidden at first");
  await page.click("#settingsBtn");
  await page.click("#setProgress");
  check(await page.isVisible("#progress"), "screen: «0 / 13» shown from the settings");
  await page.click("#setProgress");
  // the empty cells of the figure
  await page.evaluate(() => window.kuedroTest.layStored(["T", "X"]));
  await seg("setEmptyCells", "cubes");
  let b = await page.evaluate(() => window.kuedroTest.board());
  check(b.cubes > 0 && b.cubes < 64 && b.ghost, `empty cells: «Tutti i cubi» draws each cube still missing (${b.cubes})`);
  await seg("setEmptyCells", "outline");
  b = await page.evaluate(() => window.kuedroTest.board());
  check(!b.ghost && !b.grid && b.cubes === 0, "empty cells: «Solo contorno» leaves only the outline");
  await seg("setEmptyCells", "ghost");
  b = await page.evaluate(() => window.kuedroTest.board());
  check(b.ghost && b.grid && b.cubes === 0, "empty cells: «Come ora» as before");
  await page.click("#settingsClose");
  // the figure picker: in the middle of the screen
  await page.click("#goalBtn");
  const gb = await page.$eval("#goalPanel", (e) => { const r = e.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width }; });
  check(Math.abs(gb.cx - 550) < 4 && Math.abs(gb.cy - 380) < 4 && gb.w > 700, `goal picker: centred and bigger (${Math.round(gb.cx)}, ${Math.round(gb.cy)}, ${Math.round(gb.w)} wide)`);
  const sc = await page.$eval("#solCount", (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; });
  check(Math.abs(sc - 550) < 4, `solutions: the count in the middle at the top (${Math.round(sc)})`);
  await page.click("#goalClose");
  await ctx.close();

  // a small phone: the picker fits the screen, «Gioca» and «Sfida» can be pressed
  ({ ctx, page } = await open({ viewport: { width: 360, height: 480 }, isMobile: true, hasTouch: true }, "?fresh"));
  await page.waitForSelector("#goalPanel", { state: "visible", timeout: 5000 }).catch(() => {});
  const fits = await page.evaluate(() => ["goalPlay", "chStart", "goalClose"].map((id) => document.getElementById(id).getBoundingClientRect())
    .every((r) => r.top >= 0 && r.bottom <= innerHeight && r.height > 0));
  check(fits, "goal picker: on a small phone «Gioca», «Sfida» and ✕ are on the screen");
  await ctx.close();

  // the solution to play: «▶ Gioca questa soluzione» on the screen, on a low desktop window and on a phone
  for (const vp of [{ viewport: { width: 1280, height: 650 } }, { viewport: { width: 390, height: 640 }, isMobile: true, hasTouch: true }]) {
    ({ ctx, page } = await open(vp, "?fresh"));
    await page.waitForSelector("#chStart", { state: "visible", timeout: 5000 }).catch(() => {});
    await page.click("#chStart");
    await page.waitForSelector("#pvPlay", { state: "visible", timeout: 10000 }).catch(() => {});
    const ok = await page.evaluate(() => ["pvPlay", "pvBack", "pvClose", "pvMore"].map((id) => document.getElementById(id).getBoundingClientRect())
      .every((r) => r.top >= 0 && r.bottom <= innerHeight && r.height > 0));
    check(ok, `solution to play: «Gioca questa soluzione» and the counts on the screen (${vp.viewport.width}×${vp.viewport.height})`);
    await ctx.close();
  }

  // admin: a profile saved with the rows ticked, then its link opens the reduced panel
  ({ ctx, page } = await open({ viewport: { width: 1100, height: 760 } }, "?goal=Cube4x4x4&shadows=0&admin=1"));
  if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
  await page.click("#settingsBtn");
  check(await page.isVisible("#adminBox") && (await page.$$(".admin__pick")).length > 15, "admin: the profiles box and a tick on every setting");
  await page.waitForFunction(() => [...document.querySelectorAll("#adProfiles option")].some((o) => o.value === "semplice"), null, { timeout: 5000 }).catch(() => {});
  check(await page.$$eval("#adProfiles option", (os) => os.some((o) => o.value === "semplice")), "admin: the shared profiles (data/profiles.json) are listed");
  await page.click('#setHints [data-level="3"]');
  await page.click("#setProgress"); // «0 / 13» on in the profile
  for (const k of ["color", "bg", "controls", "help", "hints"]) await page.uncheck(`.setrow[data-set="${k}"] .admin__pick`);
  await page.check('.setrow[data-set="sens"] .admin__pick');
  await page.fill("#adName", "prova");
  await page.click("#adSave");
  check((await page.textContent("#adStatus")).includes("prova"), "admin: the profile saved in this browser");
  await page.click("#adLink");
  await page.waitForFunction(() => document.getElementById("adStatus").dataset.link, null, { timeout: 5000 }).catch(() => {});
  const link = await page.$eval("#adStatus", (e) => e.dataset.link);
  check(/profile=~/.test(link || ""), `admin: the link carries the profile (${(link || "").slice(0, 60)}…)`);
  await ctx.close();
  ({ ctx, page } = await open({ viewport: { width: 1100, height: 760 } }, "?goal=Cube4x4x4&shadows=0&" + new URL(link).search.slice(1)));
  if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
  const pr = await page.evaluate(() => window.kuedroTest.profile());
  check(pr.reduced && pr.name === "prova" && JSON.stringify(pr.panel) === JSON.stringify(["sens"]), `profile: the link opens with the profile (${JSON.stringify(pr)})`);
  check(await page.isVisible("#progress"), "profile: its settings are the base («0 / 13» on)");
  await page.click("#settingsBtn");
  const rows = await page.$$eval("#settingsPanel .setrow[data-set]", (rs) => rs.filter((r) => r.offsetParent).map((r) => r.dataset.set));
  check(JSON.stringify(rows) === JSON.stringify(["sens", "reset"]) && (await page.isVisible("#profileBar")), `profile: the reduced panel shows only its rows (${rows})`);
  await page.click("#settingsClose");
  await ctx.close();
  // admin: what changes there is what the simple game shows, in this browser
  {
    const go = async (q) => { await page.goto(url + q); await page.waitForSelector("#tray .card", { state: "attached" }); if (await page.isVisible("#goalPanel")) await page.click("#goalClose"); };
    const simple = () => page.evaluate(() => ({ progress: !document.getElementById("progress").classList.contains("hidden") && document.getElementById("progress").offsetParent !== null,
      color: document.getElementById("colorPick").value, multi: document.getElementById("colorMulti").classList.contains("btn--on"), controls: window.kuedroTest.controls() }));
    const pick = (hex) => page.$eval("#colorPick", (e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, hex);
    ({ ctx, page } = await open({ viewport: { width: 1100, height: 760 } }, "simple", /404.*\/profiles/)); // a server not updated, below
    // a choice of the player in the simple game, and changes made with the admin of before (kept with the full game's)
    await pick("#00ff00");
    await page.evaluate(() => localStorage.setItem("kuedro.settings", JSON.stringify({ progress: true })));
    await go("?admin=1");
    await go("");
    let s = await simple();
    check(s.progress && s.multi, `admin → simple: the changes made before enter the simple game (${JSON.stringify(s)})`);
    await go("?admin=1");
    await page.click("#settingsBtn");
    check((await page.textContent("#adEditing")).includes("semplice"), "admin: it edits «semplice», and says so");
    await pick("#3366cc");
    await page.click("#ctlButtons");
    await page.click("#setProgress");
    await page.check('.setrow[data-set="sens"] .admin__pick');
    await go("");
    s = await simple();
    check(!s.progress && s.color === "#3366cc" && !s.multi && s.controls === "bottoni", `admin → simple: colour, controls and settings with no other step (${JSON.stringify(s)})`);
    await page.click("#settingsBtn");
    check(await page.isVisible('.setrow[data-set="sens"]'), "admin → simple: the row ticked shows in ⚙");
    // the full game keeps its own settings
    await go("?advanced=1");
    s = await simple();
    check(s.progress && s.controls === "gesti", `admin: the full game is left alone (${JSON.stringify(s)})`);
    // published for everyone: in the server's table, seen by who never was here; without the server it stays in this browser
    const table = {}, server = { status: 404 }, said = (re) => page.waitForFunction((t) => new RegExp(t).test(document.getElementById("adStatus").textContent), re.source, { timeout: 5000 }).then(() => true, () => false);
    await ctx.route(SHARED, fakeProfiles(table, server));
    await go("?admin=1");
    await page.click("#settingsBtn");
    await page.click("#adPublish");
    check(await said(/server va aggiornato/) && !table.semplice, "admin: «Pubblica per tutti» with a server not updated says so");
    server.status = 0;
    await page.click("#adPublish");
    check(await said(/vale per tutti/) && table.semplice?.color === "#3366cc" && table.semplice.panel.includes("sens"), "admin: «Pubblica per tutti» puts the profile in the database");
    check((await page.evaluate(() => localStorage.getItem("kuedro.profiles"))) === "{}", "admin: then the copy of this browser gives way");
    {
      const other = await browser.newContext({ viewport: { width: 1100, height: 760 } });
      await other.route(DB, fakeDb(allGoals));
      await other.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
      await other.route(SHARED, fakeProfiles(table));
      const player = await other.newPage();
      trackErrors(player);
      await player.goto(url);
      await player.waitForSelector("#tray .card", { state: "attached" });
      check((await player.$eval("#colorPick", (e) => e.value)) === "#3366cc", "database: another player's simple game has the published profile, over the file's");
      await other.close();
    }
    // taken off the database at the second press: the file's comes back
    await page.click("#adDelete");
    check(await said(/tocca ancora/) && !!table.semplice, "admin: «Elimina» asks again for a profile of everyone");
    await page.click("#adDelete");
    check(await said(/Eliminato .* dal database/) && !table.semplice, "admin: «Elimina» takes it off the database");
    s = await simple();
    check(s.multi, `admin: and the file's profile holds again (${JSON.stringify(s)})`);
    await pick("#3366cc");
    await page.click("#setReset");
    await go("");
    s = await simple();
    check(s.multi && s.controls === "gesti", `admin: «Ripristina» goes back to the shared profile (${JSON.stringify(s)})`);
    await ctx.close();
  }
  // the pieces are kept for the session: back after a reload (not with ?fresh)
  ({ ctx, page } = await open({ viewport: { width: 1100, height: 760 } }, "?goal=Cube4x4x4&shadows=0"));
  if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
  await page.evaluate(() => window.kuedroTest.layStored(["T", "X"]));
  const before = await page.evaluate(() => window.kuedroTest.onBoard());
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  const after = await page.evaluate(() => window.kuedroTest.onBoard());
  check(before.length > 0 && before === after && !(await page.isVisible("#goalPanel")), `session: the pieces are back after a reload (${after.split("|").length} on the board)`);
  await ctx.close();
  // a shared profile by its name
  ({ ctx, page } = await open({ viewport: { width: 1100, height: 760 } }, "?goal=Cube4x4x4&shadows=0&profile=semplice"));
  const ps = await page.evaluate(() => window.kuedroTest.profile());
  check(ps.reduced && ps.name === "semplice", "profile: profile=semplice from data/profiles.json");
  await ctx.close();
  // the game with no parameter is the simple one; ?advanced=1 the full one
  ({ ctx, page } = await open({ viewport: { width: 1100, height: 760 } }, "simple"));
  const pd = await page.evaluate(() => window.kuedroTest.profile());
  check(pd.reduced && pd.name === "semplice", `profile: with no parameter the game is «semplice» (${JSON.stringify(pd)})`);
  await page.click("#settingsBtn");
  const shown = await page.$$eval("#settingsPanel .setrow[data-set]", (rs) => [...new Set(rs.filter((r) => r.offsetParent).map((r) => r.dataset.set))]);
  const hidden = ["gapStart", "gapMove", "gapFixed", "bevel", "bevelFixed", "bevelRound", "emptyCells", "hints", "solCount", "solLocal", "bg", "progress"];
  check(!hidden.some((k) => shown.includes(k)) && !(await page.isVisible("#settingsPanel h3:text-is('Aiuti')")),
    `profile: «semplice» hides gaps, bevels, empty cells, the help section, background, pieces placed (shown: ${shown})`);
  await page.click("#settingsClose");
  await page.goto(url + "?advanced=1");
  await page.waitForSelector("#tray .card", { state: "attached" });
  const pa = await page.evaluate(() => window.kuedroTest.profile());
  check(!pa.reduced && !pa.name, `profile: ?advanced=1 is the full game (${JSON.stringify(pa)})`);
  await ctx.close();
});

section("aiuto-misto", "Aiuto «Mista»: prima i pezzi fuori dalla figura, poi quale pezzo e dove va", async () => {
  const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } });
  await page.goto(url + "?advanced=1&goal=Square8x8&shadows=0&hints=4");
  await page.waitForSelector("#tray .card", { state: "attached" });
  const shown = () => page.evaluate(() => window.kuedroTest.hint());
  const tap = async () => {
    const n = await page.evaluate(() => window.kuedroTest.hintCount());
    await page.click("#hint");
    await page.waitForFunction((k) => window.kuedroTest.hintCount() > k, n, { timeout: 15000 });
    return { hint: await shown(), toast: await page.textContent("#toast") };
  };
  const name = (toast) => toast.match(/Prova con (?:Pezzo )?(\w+)/)?.[1];
  // nothing out of the figure: the piece, then its place, then another place
  const one = await tap(), two = await tap(), three = await tap();
  check(!one.hint && !!name(one.toast), `mixed hint: the first tap only names a piece (${one.toast})`);
  check(two.hint && (await page.evaluate((n) => window.kuedroTest.piece(n).onBoard, two.hint.piece)) === false && two.toast.includes(name(one.toast)), `mixed hint: the second shows where it goes (${two.toast})`);
  check(three.hint && three.hint.piece === two.hint.piece && three.hint.k !== two.hint.k, "mixed hint: the third shows another place of the same piece");
  await page.evaluate(() => window.kuedroTest.placeHint());
  await page.waitForTimeout(150);
  // the next piece named, but another one laid round the figure and let go: the hint is for that one, at once
  const next = await tap();
  check(!next.hint && !!name(next.toast), `mixed hint: after a piece in its place, the next is named (${next.toast})`);
  const other = await page.evaluate((not) => {
    const out = ["T", "U", "W", "Z"].find((n) => !not.includes(n) && !window.kuedroTest.piece(n).onBoard);
    return { out, card: ["X", "T", "U", "W", "Z"].indexOf(out) };
  }, [name(next.toast)]);
  await (await page.$$("#tray .card"))[other.card].click();
  await page.click("#done");
  const loose = await tap();
  check(loose.hint && loose.hint.piece === other.out, `mixed hint: a piece out of the figure gets its place at once (${other.out}, ${loose.toast})`);
  // a piece in its place held, one still out: the hint is for the one out
  await page.click("#done");
  await (await page.$$("#tray .card"))[["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O", "Jolly"].indexOf(two.hint.piece)].click();
  const held = await tap();
  check(held.hint && held.hint.piece === other.out && (await page.textContent("#pieceName")).includes(other.out), `mixed hint: also with a well placed piece in hand (${held.toast})`);
  await ctx.close();
});

section("vuoti", "Posti vuoti nascosti, un pezzo alla volta («Fatto»), Aiuto del pezzo scelto, separazione tra i pezzi", async () => {
  let ctx, page;
  // Empty places walled in by the pieces: told and shown; the groove between pieces is an option
  {
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 }, hasTouch: true }));
    await page.goto(url + "?advanced=1&goal=Pyramid2&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await page.evaluate(() => window.kuedroTest.layStored(["O"]));
    await page.waitForTimeout(200);
    const holes = await page.evaluate(() => window.kuedroTest.holes());
    check(holes.length === 1 && (await page.isVisible("#holes")) && (await page.textContent("#holes")).includes("1 posto vuoto nascosto"), `holes: an empty place no one can see is told (${holes})`);
    // one piece at a time: another one on the board only after «Fatto»; «Aiuto» is for the piece selected
    {
      const card = async (n) => (await page.$$("#tray .card"))[["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O", "Jolly"].indexOf(n)].click();
      await card("T");
      check((await page.textContent("#pieceName")).includes("T"), "select: a piece on the board taken from its card");
      await card("U");
      check((await page.textContent("#pieceName")).includes("T") && (await page.textContent("#toast")).includes("Fatto"), "select: another piece on the board refused while one is held");
      await page.click("#done");
      await card("U");
      check((await page.textContent("#pieceName")).includes("U"), "select: after «Fatto» the other piece is taken");
      const h = await hint(page);
      check(h && h.piece === "U", `hint: for the piece selected (${h && h.piece})`);
      await page.click("#done");
    }
    await page.evaluate(() => window.kuedroTest.layStored([]));
    await page.waitForTimeout(200);
    check(await page.isHidden("#holes"), "holes: none once the figure is full");
    // three grooves: the pieces put down, the one held, the ones the challenge laid (a slider each)
    const slide = async (id, v) => page.evaluate(([i, x]) => { const el = document.getElementById(i); el.value = x; el.dispatchEvent(new Event("input")); }, [id, v]);
    const gap = (n) => page.evaluate((x) => window.kuedroTest.gapOf(x), n);
    const withGap = await page.evaluate(() => window.kuedroTest.geometryGap("X"));
    await page.click("#settingsBtn");
    await slide("setGapFixed", 0);
    const noGap = await page.evaluate(() => window.kuedroTest.geometryGap("X"));
    check(noGap[0] > withGap[0] + 0.05 && (await page.textContent("#setGapFixedOut")) === "0%", `gap: «fissati» at 0, the pieces put down fill their cells (${withGap[0].toFixed(2)} -> ${noGap[0].toFixed(2)})`);
    await slide("setGapMove", 12);
    await page.click("#settingsClose");
    await page.evaluate(() => window.kuedroTest.layStored(["O"])); // not solved: a piece can be taken
    if (await page.isVisible("#solvedClose")) await page.click("#solvedClose");
    await (await page.$$("#tray .card"))[1].click(); // T, on the board: held
    // the groove changes with the next frame drawn: wait for it (frames are few on a busy machine)
    await page.waitForFunction(() => Math.abs(window.kuedroTest.gapOf("T") - 0.12) < 1e-6, null, { timeout: 10000 }).catch(() => {});
    check(Math.abs((await gap("T")) - 0.12) < 1e-6 && Math.abs((await gap("X")) - 0) < 1e-6, `gap: the piece held has the «mobile» groove, the others the «fissati» one (${await gap("T")}, ${await gap("X")})`);
    await page.click("#done");
    await page.waitForFunction(() => Math.abs(window.kuedroTest.gapOf("T")) < 1e-6, null, { timeout: 10000 }).catch(() => {});
    check(Math.abs(await gap("T")) < 1e-6, "gap: put down, back to the «fissati» groove");
    await page.click("#settingsBtn");
    await slide("setGapFixed", 3);
    await slide("setGapMove", 3);
    // the rounded edges: one slider for the pieces, one for those put down (T, put down above)
    const bevel = (n) => page.evaluate((x) => window.kuedroTest.bevelOf(x), n);
    const bevelStart = await bevel("T");
    await slide("setBevelFixed", 30);
    await slide("setBevel", 5);
    await page.waitForFunction(() => Math.abs(window.kuedroTest.bevelOf("T") - 0.3) < 1e-6, null, { timeout: 10000 }).catch(() => {});
    const bevelOut = await page.textContent("#setBevelFixedOut");
    check(Math.abs(bevelStart - 0.14) < 1e-6 && Math.abs((await bevel("T")) - 0.3) < 1e-6 && bevelOut === "30%", `bevel: «Smussatura: fissati» rounds the pieces put down, not «Smussatura dei pezzi» (${bevelStart} -> ${await bevel("T")}, ${bevelOut})`);
    await slide("setBevelFixed", 14);
    await slide("setBevel", 14);
    // the round profile: a toggle, on every piece at once
    await page.click("#setBevelRound");
    check((await page.evaluate(() => window.kuedroTest.roundOf("T"))) === 1 && (await page.textContent("#setBevelRound")) === "Sì", "bevel: «Smussatura tonda» on, the pieces rounder");
    await page.click("#setBevelRound");
    check((await page.evaluate(() => window.kuedroTest.roundOf("T"))) === 0, "bevel: «Smussatura tonda» off, the classic one back");
    await page.click("#settingsClose");
    await ctx.close();
  }
  {
    // a piece put down where no solution is left glows; moved away, it stops
    let ctx, page;
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 }, hasTouch: true }, "?goal=Cube4x4x4&shadows=0"));
    await page.evaluate(() => window.kuedroTest.layStored(["T", "X", "Y"]));
    await (await page.$$("#tray .card"))[1].click(); // T from the tray
    await page.evaluate(() => window.kuedroTest.put("T", [1, 2, 0], 1));
    await page.click("#done");
    const answer = await reactionOf(page, "T");
    const dead = await page.waitForFunction(() => window.kuedroTest.dead(), null, { timeout: 20000 }).then((h) => h.jsonValue(), () => null);
    check(answer?.kind === "bad" && answer.mark === "✗", `reaction: the piece shakes when no solution is left (${JSON.stringify(answer)})`);
    check(dead === "T" && (await page.textContent("#toast")).includes("nessuna soluzione"), `dead end: the piece put down glows when no solution is left (${dead})`);
    await page.evaluate(() => window.kuedroTest.layStored(["T", "X", "Y"]));
    await page.waitForTimeout(100);
    check((await page.evaluate(() => window.kuedroTest.dead())) === null, "dead end: the board changed, no more glow");
    // put where the stored solution has it: a happy hop, then exactly back in its place
    await page.evaluate(() => window.kuedroTest.layStored(["X", "Y"]));
    const letGoT = async () => { await (await page.$$("#tray .card"))[1].click(); await page.click("#done"); };
    await letGoT();
    const good = await reactionOf(page, "T");
    check(good?.kind === "good" && good.mark === "✓" && (await page.evaluate(() => window.kuedroTest.dead())) === null, `reaction: the piece hops when a solution is still there (${JSON.stringify(good)})`);
    await page.waitForFunction(() => !window.kuedroTest.reaction("T"), null, { timeout: 20000 }).catch(() => {});
    await settle(page);
    check((await page.evaluate(() => window.kuedroTest.lag("T").dist)) < 0.02 && (await page.locator(".reaction").count()) === 0, "reaction: over, the piece in its place and the sign gone");
    // switched off in ⚙: checked all the same, no animation
    await page.click("#settingsBtn");
    await page.click("#setReactions");
    await page.click("#settingsClose");
    await letGoT();
    await page.waitForTimeout(1500);
    check((await page.evaluate(() => window.kuedroTest.settings().reactions)) === false && (await page.locator(".reaction").count()) === 0, "reaction: none with the setting off");
    await ctx.close();
  }
});

section("foto-livelli", "Foto 3/4 di una figura su più livelli (3 foto)", async () => {
  let ctx, page;
  // A figure on more levels from photos at an angle: the scene itself, drawn from 3 corners with pieces of the
  // stored solution in, is the photo; then the board is emptied and the figure rebuilt from the 3 photos
  {
    const cubeSol = goalsJson.find((g) => g.name === "Cube4x4x4").solution;
    const real = ["X", "T", "U", "W"].flatMap((n2) => cubeSol[n2]).map((c) => c.join()).sort();
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 } }));
    await page.goto(url + "?advanced=1&goal=Cube4x4x4&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await page.evaluate((cells) => window.kuedroTest.photo.setFilled(cells), real);
    await page.evaluate(() => window.kuedroTest.photo.check());
    await page.waitForFunction(() => window.kuedroTest.photo.verdict() === "yes", null, { timeout: 60000 });
    const shots = [];
    for (const k of [0, 2, 4]) {
      await page.evaluate((k2) => window.kuedroTest.view(k2), k);
      await page.waitForTimeout(1500);
      shots.push(await page.evaluate(() => window.kuedroTest.snapshot()));
    }
    await page.evaluate(() => window.kuedroTest.restart());
    await page.click("#goalBtn");
    await page.click("#photoBtn");
    check(/tre quarti/.test(await page.textContent("#photoHelp")) && (await page.textContent("#photoPick")).includes("3/4"),
      "photo 3/4: a figure on more levels asks for photos at an angle");
    for (const [i, s2] of shots.entries()) {
      await page.evaluate((u) => window.kuedroTest.photo.addView(u), s2.url);
      await page.evaluate(([i2, c]) => window.kuedroTest.photo.viewCorners(i2, c), [i, s2.corners]);
    }
    const sure = await page.evaluate(() => window.kuedroTest.photo.filled());
    const maybe = await page.evaluate(() => window.kuedroTest.photo.maybe());
    check((await page.$$("#photoViews .btn")).length === 3 && await page.isVisible("#photoFocal"), "photo 3/4: a tab for each photo, with the perspective slider");
    check(sure.length >= 8 && sure.every((k) => real.includes(k)) && real.every((k) => sure.includes(k) || maybe.includes(k)),
      `photo 3/4: the cubes seen for sure are all real, and every real one is sure or hidden (${sure.length} sure, ${maybe.length} hidden, ${real.length} real)`);
    // a tap on a cube's dot corrects it: with a piece -> hidden, and back by two more taps
    const dot = await page.evaluate(() => window.kuedroTest.photo.filled().map((k) => window.kuedroTest.photo.dotOf(k)).find(Boolean));
    if (dot) {
      await page.mouse.click(dot.x, dot.y);
      const after = await page.evaluate(() => window.kuedroTest.photo.filled().length);
      await page.mouse.click(dot.x, dot.y); await page.mouse.click(dot.x, dot.y);
      const again = await page.evaluate(() => window.kuedroTest.photo.filled().length);
      check(after === sure.length - 1 && again === sure.length, `photo 3/4: a tap on a dot corrects its cube (${sure.length} → ${after} → ${again})`);
    } else check(false, "photo 3/4: a dot to tap");
    await page.click("#photoBuild");
    await page.waitForFunction(() => ["yes", "no", "unknown", "cells"].includes(window.kuedroTest.photo.verdict()), null, { timeout: 60000 });
    const v3 = await page.evaluate(() => window.kuedroTest.photo.verdict());
    const placed3 = await page.evaluate(() => window.kuedroTest.photo.placed());
    check(v3 === "yes" && sure.every((k) => placed3.includes(k)), `photo 3/4: «Controlla» finds a solution keeping the cubes seen (${v3}, ${placed3.length} cells laid)`);
    await ctx.close();
  }
});

section("foto-angoli", "Foto 3/4: angoli trovati da soli", async () => {
  let ctx, page;
  // The corners found by themselves: the whole cube built (with the hints), photographed from two corners
  {
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 }, hasTouch: true }));
    await page.goto(url + "?advanced=1&goal=Cube4x4x4&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await solveWithHints(page);
    await page.click("#solvedClose");
    const shots = [];
    for (const k of [2, 4]) {
      await page.evaluate((k2) => window.kuedroTest.view(k2), k);
      await page.waitForTimeout(1500);
      shots.push(await page.evaluate(() => window.kuedroTest.snapshot()));
    }
    await page.evaluate(() => window.kuedroTest.restart());
    await page.click("#goalBtn");
    await page.click("#photoBtn");
    const off = [];
    for (const [i, s2] of shots.entries()) {
      await page.evaluate((u) => window.kuedroTest.photo.addView(u), s2.url);
      const info = await page.evaluate((i2) => window.kuedroTest.photo.viewInfo(i2), i);
      // the cube is the same from any side: the corners in any turn
      off.push(Math.min(...[0, 1, 2, 3].map((sh) => Math.max(...info.corners.map((c, j) => Math.hypot(c[0] - s2.corners[(j + sh) % 4][0], c[1] - s2.corners[(j + sh) % 4][1]))))));
    }
    const kept = (await page.evaluate(() => window.kuedroTest.photo.filled().length + window.kuedroTest.photo.maybe().length));
    check(off.every((d) => d < 40) && kept === 64, `photo 3/4: the corners are found by themselves (off by ${off.map(Math.round).join(", ")} px, ${kept} of 64 cubes kept)`);
    await ctx.close();
  }
});

section("foto-strati", "Foto a strati: griglie segnate a mano sul cubo", async () => {
  let ctx, page;
  // A figure with layers: the grids of the layers marked by hand; the cube with pieces of its stored solution
  const cube = goalsJson.find((g) => g.name === "Cube4x4x4").solution;
  const built = ["X", "T", "U"].flatMap((n2) => cube[n2]).map((c) => c.join());
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.goto(url + "?advanced=1&goal=Cube4x4x4");
  await page.waitForSelector("#tray .card", { state: "attached" });
  await page.click("#goalBtn");
  await page.click("#photoBtn");
  check(!(await page.isVisible("#photoLayers")) && !(await page.isVisible("#photoInvert")) && /tre quarti/.test(await page.textContent("#photoHelp")),
    "photo: a figure on more levels has no layer photos, only photos at an angle");
  await page.evaluate((b) => window.kuedroTest.photo.setFilled(b), built);
  await page.click("#photoBuild");
  await page.waitForFunction(() => ["yes", "no", "unknown", "cells"].includes(window.kuedroTest.photo.verdict()), null, { timeout: 60000 });
  const v2 = await page.evaluate(() => window.kuedroTest.photo.verdict());
  const placed2 = await page.evaluate(() => window.kuedroTest.photo.placed());
  check(v2 === "yes" && JSON.stringify(placed2) === JSON.stringify(built.slice().sort()), `photo: on the cube too a whole solution keeps what was built (${v2}, ${placed2.length} cells)`);
  await ctx.close();
});

section("fonti", "⚙ «Leggi figure e soluzioni da»: le tabelle goals, goalsNT e figures", async () => {
  const cube = goalsJson.find((g) => g.name === "Cube4x4x4"), horns = goalsJson.find((g) => g.name === "RockHorns");
  const slab = [];
  for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 4; z++) slab.push([x, y, z]);
  const solutionRow = (goal, { idOf }, sol) => ({ goal, ...Object.fromEntries(Object.entries(sol).map(([n, cs]) =>
    ["hash_" + n, cs.map(idOf).sort((a, b) => a - b).map((i) => String(i).padStart(2, "0")).join("").padEnd(10, "0")])) });
  const brick = rowOf("Mattone d'oro", slab, 9), same = rowOf("Il mio cubo", cube.cells, 7), rock = rowOf("Città 🤘", horns.cells, 8);
  const nt = { goals: [brick.row, same.row, rock.row], solutions: [solutionRow("Il mio cubo", same, cube.solution), solutionRow("Città 🤘", rock, horns.solution), solutionRow("Città 🤘", rock, horns.solution)] };
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 } }), asked = [];
  await ctx.route(DB, fakeDb(goalsJson, { nt, log: asked }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  const other = slab.map(([x, y, z]) => [z, x, y]);
  await ctx.route(FIGURES, fakeFigures([{ code: encodeFigure(slab), title: "Vecchio nome" }, { code: encodeFigure(other), title: "Solo vecchia" }]));
  const page = await ctx.newPage();
  trackErrors(page, /status of 500 .*\/query/); // the busy server
  const shown = () => page.$$eval("#goalGrid .card", (l) => l.filter((e) => e.offsetParent).map((e) => e.querySelector(".card__label").textContent).join());
  const becomes = async (want, text) => {
    for (let i = 0; i < 100 && (await shown()) !== want; i++) await page.waitForTimeout(100);
    check((await shown()) === want, `sources: ${text} (${await shown()})`);
  };
  const openMenu = async (query) => {
    await page.goto(url + "?advanced=1&shadows=0&" + query);
    await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
  };
  const tap = async (source) => {
    await page.click("#settingsBtn");
    await page.click(`#setSources button:text-is("${source}")`);
    await page.click("#settingsClose");
    await page.click("#goalBtn");
  };
  const game = "Quadrato 8×8,Triangolo,Cubo 4×4×4,Piramide,Prisma 6×6×2,Tre cubi,Rock n' Roll";
  await openMenu("goal=Cube4x4x4");
  await becomes(game + ",Mattone d'oro", "at first goals and goalsNT, a figure in both once");
  /** The table written on each card shown. */
  const tables = () => page.$$eval("#goalGrid .card", (l) => l.filter((e) => e.offsetParent).map((e) => e.querySelector(".card__table").textContent).join());
  check((await tables()) === "goals,goals,goals,goals,goals,goals,goalsNT,goalsNT", `sources: each card tells its table, the game's own figure that of the server (${await tables()})`);
  await tap("figures");
  await becomes(game + ",Mattone d'oro,Solo vecchia", "with figures, those only there");
  check((await tables()).endsWith("goalsNT,goalsNT,figures"), `sources: also that of figures (${await tables()})`);
  await tap("figures");
  await tap("goals");
  await becomes("Il mio cubo,Città 🤘,Mattone d'oro", "goalsNT alone, in the order of the levels");
  await tap("goalsNT");
  await becomes("Il mio cubo,Città 🤘,Mattone d'oro", "one source at least stays on");
  // the solutions come from the table of the figure's source
  asked.length = 0;
  await page.click('#goalGrid .card:has(.card__label:text-is("Il mio cubo"))');
  await page.waitForURL(/goal=mia-/, { timeout: 15000 });
  await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  if (!(await page.isVisible("#previewPanel"))) { if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn"); await page.click("#chStart"); }
  await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return p.open && !p.busy && p.solution; }, null, { timeout: 15000 });
  check((await page.textContent("#pvSource")) === "Soluzioni esistenti: 1 · origine dati: database" && asked.some((q) => /^SELECT hash_X.* FROM solutionsNT .* LIMIT 0,1$/.test(q)) && !asked.some((q) => /FROM solutions /.test(q)),
    `sources: the solutions of a figure of goalsNT are read from solutionsNT (${await page.textContent("#pvSource")}; ${asked.join(" | ")})`);
  // viewer.html: the figures of goalsNT in a group of their own, with the solutions of solutionsNT
  {
    rock.row.opts = JSON.stringify({ print: "top~CIAO 🤘" });
    const viewer = url.replace(/index\.html$/, "viewer.html"), loaded = () => page.evaluate(() => window.kuedroViewer.loaded);
    await page.goto(viewer + "?goal=Cube4x4x4&id=0");
    await page.waitForFunction(() => window.kuedroViewer?.loaded && document.querySelectorAll("#goal optgroup").length === 2, null, { timeout: 15000 });
    const names = await page.$$eval("#goal optgroup:last-child option", (l) => l.map((o) => o.textContent).join());
    check(names === "Il mio cubo,Città 🤘,Mattone d'oro" && (await loaded()).table === "goals", `sources: viewer.html, «Forma» has the figures of goalsNT too (${names})`);
    asked.length = 0;
    await page.selectOption("#goal", { label: "Città 🤘" });
    await page.waitForFunction(() => window.kuedroViewer.loaded.goal === "Città 🤘", null, { timeout: 15000 });
    await page.click("#next");
    await page.waitForFunction(() => window.kuedroViewer.loaded.id === 1, null, { timeout: 15000 });
    const got = await loaded(), q = new URL(page.url()).searchParams;
    check(got.cells === 64 && got.pieces.length === 13 && q.get("table") === "goalsNT" && q.get("goal") === "Città 🤘" && asked.some((s) => /^SELECT hash_X.* FROM solutionsNT .* LIMIT 1,1$/.test(s)) && !asked.some((s) => /FROM solutions /.test(s)),
      `sources: viewer.html shows a solution of solutionsNT (${asked.join(" | ")})`);
    const ownPrint = () => page.evaluate(() => window.kuedroViewer.printed().length);
    check((await ownPrint()) > 0 && !q.has("print"), "sources: viewer.html, the figure's own print (goalsNT.opts)");
    await page.click("#printBtn");
    await page.click('#printSides [data-side="top"]');
    check((await ownPrint()) === 0 && (await page.isVisible("#printOwn")), "sources: viewer.html, the figure's own print taken off");
    await page.click("#printOwn");
    check((await ownPrint()) > 0 && !new URL(page.url()).searchParams.has("print"), "sources: viewer.html, «Della figura» puts it back");
    await page.reload();
    await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    check((await loaded()).goal === "Città 🤘" && (await loaded()).id === 1, "sources: viewer.html opens it again from the address");
    await page.selectOption("#goal", { label: "Mattone d'oro" });
    await page.waitForFunction(() => document.getElementById("status").classList.contains("err"), null, { timeout: 15000 });
    check(/nessuna soluzione/.test(await page.textContent("#status")) && !(await page.$("#pieces .chip")), "sources: viewer.html, a figure without solutions is told, no pieces of another");
    // a search is filling solutionsNT: the server refuses while it writes, and the solutions come while the page is open
    let refused = 0;
    await ctx.route(DB, (r) => (refused++ < 2 ? r.fulfill({ status: 500, headers: { "Access-Control-Allow-Origin": "*" }, body: "SQLITE_BUSY: database is locked" }) : r.fallback()));
    nt.solutions.push({ ...solutionRow("Mattone d'oro", brick, cube.solution), hash_X: "0102030405" });
    await page.click("#show");
    await page.waitForFunction(() => window.kuedroViewer.loaded.goal === "Mattone d'oro", null, { timeout: 15000 }).catch(() => {});
    check((await loaded()).goal === "Mattone d'oro" && refused > 2, `sources: viewer.html, a solution found meanwhile, after the server was busy (${await page.textContent("#status")})`);
    await page.goto(viewer + "?goal=Città 🤘&table=goalsNT&db=off");
    await page.waitForFunction(() => document.getElementById("status").classList.contains("err"), null, { timeout: 15000 });
    check(/non si possono leggere/.test(await page.textContent("#status")) && new URL(page.url()).searchParams.get("goal") === "Città 🤘", "sources: viewer.html without the server says so, the address stays");
  }
  // build.html: both groups to start from
  await page.goto(url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/"));
  await page.waitForFunction(() => document.querySelectorAll("#startFrom optgroup").length === 2, null, { timeout: 15000 }).catch(() => {});
  const groups = await page.$$eval("#startFrom optgroup", (l) => l.map((g) => g.label + ": " + [...g.children].map((o) => o.textContent).join()));
  check(groups.length === 2 && groups[0].startsWith("Figure del gioco (goals): Quadrato") && groups[1] === "Figure create (goalsNT): Il mio cubo,Città 🤘,Mattone d'oro", `sources: «Parti da…» in build.html has goals and goalsNT (${groups.join(" / ")})`);
  await ctx.close();
});

section("serigrafia", "un disegno sulle facce della figura: scelto in build.html, sui pezzi al loro posto, spento da ⚙", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await ctx.route(DB, fakeDb(allGoals));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  await ctx.route(FIGURES, fakeFigures([], {}, {}, {}));
  const page = await ctx.newPage();
  trackErrors(page);
  await page.goto(url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/") + "?advanced=1");
  await page.waitForFunction(() => window.kuedroBuild && document.querySelectorAll("#startFrom option").length > 2, null, { timeout: 15000 });
  await page.selectOption("#startFrom", "Cube4x4x4");
  const printed = () => page.evaluate(() => window.kuedroBuild.printed());
  check((await printed()) === 0, "print: none until a side is chosen");
  await page.click('#printSides [data-side="front"]');
  const one = await printed();
  await page.click('#printSides [data-side="top"]');
  check(one === 16 && (await printed()) === 28, `print: the cubes of the sides chosen carry it (${one}, ${await printed()})`);
  await page.selectOption("#printWhat", "text");
  await page.fill("#printText", "CIAO");
  await page.reload();
  await page.waitForFunction(() => window.kuedroBuild?.printed() === 28, null, { timeout: 15000 });
  check((await page.inputValue("#printText")) === "CIAO", "print: still there after a reload");
  // the picture moved and resized on one side, in its flat view
  check((await page.$$eval("#printPads .pad", (l) => l.map((e) => e.dataset.side).join())) === "front,top", "print: a flat view for each side chosen");
  const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("kuedro.build.draft")).print), pad = page.locator('.pad[data-side="front"] canvas');
  await pad.scrollIntoViewIfNeeded();
  const at = await pad.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width * 0.75, at.y + at.height * 0.6, { steps: 3 });
  await page.mouse.up();
  const dragged = await draft();
  check(/^front\(2[45],-(9|10|11),100\)\.top~CIAO$/.test(dragged), `print: dragged on its side (${dragged})`);
  await page.mouse.wheel(0, -300);
  await page.waitForFunction((d) => JSON.parse(localStorage.getItem("kuedro.build.draft")).print !== d, dragged, { timeout: 5000 }).catch(() => {});
  const zoomed = Number(/,(\d+)\)/.exec(await draft())?.[1]);
  check(zoomed > 120 && zoomed < 200, `print: larger with the wheel (${await draft()})`);
  await page.click('.pad[data-side="front"] [data-act="home"]');
  check((await draft()) === "front.top~CIAO", `print: «Centra» puts it back (${await draft()})`);
  await page.focus('.pad[data-side="top"] canvas');
  await page.keyboard.press("ArrowRight");
  await page.locator('.pad[data-side="top"] [data-key="zoom"]').fill("50");
  await page.click('.pad[data-side="top"] [data-act="quarter"]');
  await page.locator('.pad[data-side="top"] [data-key="turn"]').fill("-30");
  await page.click('.pad[data-side="top"] [data-act="quarter"]');
  await page.reload();
  await page.waitForFunction(() => window.kuedroBuild?.printed() === 28, null, { timeout: 15000 });
  check((await page.textContent('.pad[data-side="top"] output')) === "50% 60°", "print: place, size and turn still there after a reload");
  await page.click("#play");
  await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check(new URL(page.url()).searchParams.get("print") === "front.top(2,0,50,60)~CIAO", `print: in the address of the game (${page.url()})`);
  const inGame = () => page.evaluate(() => ({ printed: window.kuedroTest.printed(), logo: window.kuedroTest.logoShown() }));
  const empty = await inGame();
  check(!empty.printed.length && !empty.logo, "print: the pieces in the tray are plain, the square one too");
  await page.evaluate(() => window.kuedroTest.layStored());
  const { solution } = allGoals.find((g) => g.name === "Cube4x4x4");
  const wanted = Object.keys(solution).filter((n) => solution[n].some((c) => c[2] === 3 || c[1] === 3)).sort().join();
  const all = await page.waitForFunction((w) => window.kuedroTest.printed().sort().join() === w, wanted, { timeout: 15000 }).then(() => true, () => false);
  check(all, `print: in place, the pieces on the two sides carry it (${wanted}; ${(await inGame()).printed})`);
  await page.evaluate(() => document.getElementById("setFacePrint").click());
  await page.waitForFunction(() => !window.kuedroTest.printed().length, null, { timeout: 5000 });
  check((await inGame()).logo, "print: turned off in ⚙, the logo on the square piece is back");
  // the general print of ⚙, for a figure with none of its own
  const start = async (query) => {
    await page.goto(url + "?advanced=1&shadows=0&" + query);
    await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
    if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
  };
  await start("goal=Square8x8&facePrint=1");
  await page.evaluate(() => window.kuedroTest.layStored());
  await page.click("#settingsBtn");
  await page.click('#setPrintSides [data-side="top"]');
  const many = await page.waitForFunction(() => window.kuedroTest.printed().length === 13, null, { timeout: 15000 }).then(() => true, () => false);
  check(many && !(await page.isVisible("#setPrintOwn")), `print: chosen in ⚙, on every piece of the square (${(await inGame()).printed})`);
  await page.selectOption("#setPrintWhat", "text");
  await page.fill("#setPrintText", "KUEDRO");
  check((await page.evaluate(() => window.kuedroTest.settings().print)) === "top~KUEDRO", "print: a text from ⚙");
  await start("goal=Cube4x4x4&print=front");
  check((await page.evaluate(() => window.kuedroTest.settings().print)) === "top~KUEDRO", "print: the one of the address leaves the general one alone");
  // it comes up shining
  await start("goal=Square8x8&reactions=0");
  await page.evaluate(() => window.kuedroTest.layStored());
  const shone = await page.waitForFunction(() => window.kuedroTest.shining("T"), null, { timeout: 15000 }).then(() => true, () => false);
  check(shone, "print: comes up shining");
  // not where no solution is left; in a good place, once checked
  const letGo = async (at) => {
    await page.evaluate(() => window.kuedroTest.layStored(["T", "X", "Y"]));
    await (await page.$$("#tray .card"))[1].click(); // T from the tray
    if (at) await page.evaluate((c) => window.kuedroTest.put("T", c, 1), at);
    await page.click("#done");
    return reactionOf(page, "T");
  };
  await start("goal=Cube4x4x4&print=front.back.left.right.top.bottom");
  const bad = await letGo([1, 2, 0]);
  check(bad?.kind === "bad" && !(await inGame()).printed.includes("T"), `print: not where no solution is left (${JSON.stringify(bad)}; ${(await inGame()).printed})`);
  await page.evaluate(() => window.kuedroTest.layStored(["X", "Y"]));
  await (await page.$$("#tray .card"))[1].click();
  await page.click("#done");
  const comes = await page.waitForFunction(() => window.kuedroTest.printed().includes("T"), null, { timeout: 15000 }).then(() => true, () => false);
  check(comes, `print: comes where a solution is still there (${(await inGame()).printed})`);
  await ctx.close();
});

section("opzioni-figura", "le opzioni fisse di una figura (goalsNT.opts): valgono quando la si gioca, si scelgono con 📌 in admin", async () => {
  const cube = goalsJson.find((g) => g.name === "Cube4x4x4"), code = encodeFigure(cube.cells);
  const nt = { goals: [rowOf("Il mio cubo", cube.cells, 7, '{"print":"top","hints":0,"color":"#ff0000","nope":1}').row], solutions: [] };
  const list = [{ code, title: "Il mio cubo", goal: { opts: { print: "top", hints: 0, color: "#ff0000" } } }];
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await ctx.route(DB, fakeDb(allGoals, { nt }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  await ctx.route(FIGURES, fakeFigures(list));
  const page = await ctx.newPage();
  trackErrors(page);
  const start = async (query) => {
    await page.goto(url + "?shadows=0&" + query);
    await page.waitForFunction(() => window.kuedroTest && !/non ha ancora/.test(document.getElementById("adLevel").textContent), null, { timeout: 15000 });
    if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
  };
  const now = () => page.evaluate(() => window.kuedroTest.settings());
  const pin = (k) => page.click(`.setrow[data-set="${k}"] .admin__pin`);
  const saved = async (want, text) => {
    for (let i = 0; i < 60 && JSON.stringify(list[0].goal.opts) !== want; i++) await page.waitForTimeout(100);
    check(JSON.stringify(list[0].goal.opts) === want, `options: ${text} (${JSON.stringify(list[0].goal.opts)})`);
  };
  // the player: they hold, cannot be changed, and do not end up among the player's own settings
  await start("advanced=1&goal=Cube4x4x4&bg=");
  let s = await now();
  check(s.hints === 0 && s.print === "top", `options: the figure's own hold (${s.hints}, ${s.print})`);
  check(await page.$eval('.setrow[data-set="hints"]', (e) => e.inert && e.classList.contains("setrow--fixed")), "options: the player cannot change them");
  check(!(await page.$(".admin__pin")), "options: no 📌 for the player");
  await page.click("#settingsBtn");
  await page.click("#setHelp");
  const own = await page.evaluate(() => JSON.parse(localStorage.getItem("kuedro.settings")));
  check(own.help === false && !("print" in own) && !("hints" in own), `options: not saved with the player's (${JSON.stringify(own)})`);
  await page.click("#setReset");
  s = await now();
  check(s.hints === 0 && s.help === true, "options: they stay after «Ripristina»");
  await start("advanced=1&goal=Square8x8");
  s = await now();
  check(s.hints === 2 && s.print === "", `options: another figure has the general ones (${s.hints}, ${s.print})`);
  // the admin: 📌 fixes a setting for the figure open, a fixed one changes there alone
  await start("admin=1&goal=Cube4x4x4");
  if (!(await page.isVisible("#adLevel"))) await page.click("#settingsBtn");
  check((await page.textContent("#adLevel")) === "«Il mio cubo»: 3 opzioni fisse", `options: the admin is told how many (${await page.textContent("#adLevel")})`);
  check(!(await page.$('.setrow[data-set="sources"] .admin__pin')), "options: the menu's settings are not of one figure");
  await pin("emptyCells");
  const kept = (await now()).emptyCells;
  await saved(JSON.stringify({ print: "top", hints: 0, color: "#ff0000", emptyCells: kept }), "📌 fixes one");
  await page.click('#setHints [data-level="1"]');
  await saved(JSON.stringify({ print: "top", hints: 1, color: "#ff0000", emptyCells: kept }), "a fixed one changed is saved");
  const profiles = await page.evaluate(() => localStorage.getItem("kuedro.profiles") ?? "");
  check(!/"print":"top"|ff0000/.test(profiles), `options: the profile does not take them (${profiles})`);
  await pin("print");
  await saved(JSON.stringify({ hints: 1, color: "#ff0000", emptyCells: kept }), "📌 again takes it off");
  check((await now()).print === "", "options: off, the general one is back");
  await start("admin=1&goal=Square8x8");
  if (!(await page.isVisible("#adLevel"))) await page.click("#settingsBtn");
  check(/«Quadrato 8×8» non è in goalsNT/.test(await page.textContent("#adLevel")), "options: a figure not in goalsNT must be saved first");
  await pin("hints");
  check(/non è in goalsNT/.test(await page.textContent("#adStatus")), "options: 📌 says so");
  await ctx.close();
});

section("costruisci", "build.html: una figura nuova cubo per cubo, salvata, giocata e aperta da un link", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const onServer = [], down = {}, solutions = {}, searches = {};
  await ctx.route(DB, fakeDb(allGoals, { first: solutions }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  await ctx.route(FIGURES, fakeFigures(onServer, down, solutions, searches));
  const page = await ctx.newPage();
  trackErrors(page);
  const build = url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/"); // as published: next to /web and /webTS
  const ready = () => page.waitForFunction(() => window.kuedroBuild && document.querySelectorAll("#startFrom option").length > 2, null, { timeout: 15000 });
  const count = () => page.textContent("#count");
  const click = async (p, options) => { await page.mouse.click(p.x, p.y, options); };
  const face = (c, d) => page.evaluate(([c, d]) => window.kuedroBuild.faceAt(c, d), [c, d]);
  const checked = (state) => page.waitForFunction((s) => window.kuedroBuild.check() === s, state, { timeout: 60000 }).then(() => true, () => false);
  await page.goto(build);
  await ready();
  check((await count()) === "0 / 64" && (await page.isDisabled("#save")) && (await page.isDisabled("#play")), "build: starts from the empty floor, nothing to save yet");

  // cubes: on the floor, on top and on the side of another; a drag turns the view and adds none
  await click(await page.evaluate(() => window.kuedroBuild.floorAt(6, 6)));
  await click(await face([6, 0, 6], [0, 1, 0]));
  await click(await face([6, 0, 6], [0, 0, 1]));
  const cells = await page.evaluate(() => window.kuedroBuild.cells().map(String).sort());
  check(cells.join(" ") === "6,0,6 6,0,7 6,1,6", `build: a tap on the floor, on the top and on the side of a cube adds one there (${cells.join(" ")})`);
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(380, 320, { steps: 4 });
  await page.waitForTimeout(200); // at rest when let go: no inertia
  await page.mouse.up();
  check((await count()) === "3 / 64", "build: dragging turns the view, no cube added");
  await page.click("#reset");
  await click(await face([6, 1, 6], [0, 1, 0]), { button: "right" });
  check((await count()) === "2 / 64", "build: the right button removes a cube");
  await page.click("#modeRemove");
  await click(await face([6, 0, 7], [0, 1, 0]));
  check((await count()) === "1 / 64", "build: «Togli» removes the cube touched");
  await page.keyboard.press("Control+z");
  await page.click("#undo");
  check((await count()) === "3 / 64", "build: Ctrl+Z and «Annulla» bring them back");
  await page.reload();
  await ready();
  check((await count()) === "3 / 64", "build: what was being built is there after a reload");

  // a whole figure: a 65th cube is refused, shapes that cannot be made are told
  await page.selectOption("#startFrom", "Cube4x4x4");
  check((await count()) === "64 / 64" && (await checked("found")) && (await page.isEnabled("#save")), "build: starting from the game's cube, its solution is found");
  await click(await face([7, 3, 7], [0, 1, 0]));
  check((await count()) === "64 / 64" && /già 64/.test(await page.textContent("#status")), "build: no more than 64 cubes");
  await page.evaluate(() => {
    const l = [[11, 0, 11]];
    for (let x = 0; x < 9; x++) for (let z = 0; z < 7; z++) l.push([x, 0, z]);
    window.kuedroBuild.load(l);
  });
  check((await checked("parts")) && (await page.isDisabled("#level")) && (await page.isDisabled("#save")) && (await page.isDisabled("#play")), "build: a cube on its own: impossible, not saved");
  check((await page.isDisabled("#solve")) && /non ha soluzioni/.test(await page.textContent("#solutions")), "build: and no solutions to look for, it says why");

  // a slab 8 x 2 x 4: checked, saved with a name, in the list, then played
  await page.evaluate(() => {
    const l = [];
    for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 4; z++) l.push([x, y, z]);
    window.kuedroBuild.load(l);
  });
  check(await checked("found"), "build: a new figure of 64 cubes has a solution");
  await page.fill("#title", "Mattone <b>");
  await page.click("#save");
  check((await page.textContent("#mine")).includes("Mattone <b>") && (await page.isVisible("#delete")), "build: saved among «Le mie figure»");
  const told = (text) => page.waitForFunction((t) => document.getElementById("status").textContent.includes(t), text, { timeout: 5000 }).then(() => true, () => false);
  check((await told("anche sul server")) && onServer.length === 1 && onServer[0].title === "Mattone <b>" && Object.keys(onServer[0].solution).length === 13, "build: «Salva» sends it to the server too, with its solution");
  // its level, on the server
  const level = (v) => page.waitForFunction((v) => document.getElementById("level").value === v && !document.getElementById("level").disabled, v, { timeout: 5000 }).then(() => true, () => false);
  check(await level("7"), "build: once it is on the server its level shows");
  await page.fill("#level", "12");
  await page.press("#level", "Enter");
  check((await told("Livello 12 salvato")) && onServer[0].goal.level === 12, "build: and it can be changed");
  await page.fill("#level", "-3");
  await page.press("#level", "Enter");
  check((await told("numero intero")) && (await level("12")) && onServer[0].goal.level === 12, "build: not to something that is no level");
  await page.fill("#author", "Anna");
  await page.press("#author", "Enter");
  check((await told("Autore «Anna» salvato")) && onServer[0].goal.author === "Anna" && (await level("12")), "build: its author too");
  // the name is of that shape: other cubes are another figure, and its solutions do not go by the name of the first
  const title = () => page.inputValue("#title"), brick = await page.evaluate(() => window.kuedroBuild.cells());
  await click(await face([7, 1, 7], [0, 1, 0]), { button: "right" });
  check((await title()) === "", `build: with other cubes the name of the figure before goes away (${await title()})`);
  await page.click("#undo");
  check((await title()) === "Mattone <b>", "build: and with the same ones it is back");
  await page.evaluate(() => {
    const l = [];
    for (let x = 0; x < 16; x++) for (let z = 0; z < 4; z++) l.push([x, 0, z]);
    window.kuedroBuild.load(l);
  });
  const strip = await page.evaluate(() => window.kuedroBuild.code()), onServerNow = () => onServer.find((f) => f.code === strip)?.title;
  await page.click("#solve");
  await page.waitForFunction(() => document.getElementById("solve").textContent === "Ferma");
  for (let i = 0; i < 50 && !onServerNow(); i++) await page.waitForTimeout(100);
  check(/^Figura \d+$/.test(onServerNow()) && (await title()) === onServerNow() && onServer.some((f) => f.title === "Mattone <b>"), `build: «Trova le soluzioni» saves it by a name of its own (${onServerNow()})`);
  await page.click("#solve");
  await page.waitForFunction(() => document.getElementById("solve").textContent !== "Ferma"); // its last request has gone: below the server forgets the figure
  await page.fill("#title", "Mattone <b>");
  await page.click("#save");
  check((await told("anche sul server")) && onServerNow() === "Mattone <b> (2)" && (await title()) === "Mattone <b> (2)", `build: the name of another figure is not taken (${onServerNow()})`);
  onServer.find((f) => f.code === strip).title = "Striscia"; // as if another player had named it
  await page.click("#save");
  check((await told("si chiama «Striscia»")) && (await title()) === "Striscia" && (await page.textContent("#mine")).includes("Striscia"), "build: the page shows the name the server has for it");
  await page.click("#delete");
  onServer.splice(onServer.findIndex((f) => f.code === strip), 1);
  await page.evaluate((l) => window.kuedroBuild.load(l), brick);
  check((await title()) === "Mattone <b>", "build: a figure opened again has its own name");
  await page.click("#play");
  await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  const link = page.url();
  check((await page.textContent("#goalName")) === "Mattone <b>" && /goal=mia-8x2x4-/.test(link), `build: «Gioca» opens the game on the new figure (${link.split("?")[1]})`);
  await page.click("#goalBtn");
  // the server's copy of the same figure comes later, and stays hidden
  await page.waitForFunction(() => document.querySelectorAll("#goalGrid .card").length > 8, null, { timeout: 10000 });
  const shown = await page.$$eval("#goalGrid .card", (l) => l.filter((e) => e.offsetParent).length);
  check(shown === 8, `build: the menu lists it with the 7 figures (${shown})`);
  await page.click("#chStart");
  await page.waitForFunction(() => !document.getElementById("pvPlay").disabled, null, { timeout: 30000 });
  await page.click("#pvPlay");
  check(await page.isVisible("#tray .card--placed"), "build: a challenge on the solution found");

  // the link alone, in a browser that has never seen the figure
  const other = await browser.newContext({ viewport: { width: 1000, height: 720 } });
  await other.route(DB, fakeDb(allGoals, { first: solutions }));
  await other.route(FIGURES, fakeFigures(onServer, {}, solutions, searches));
  const guest = await other.newPage();
  trackErrors(guest);
  await guest.goto(link);
  await guest.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check((await guest.textContent("#goalName")) === "Mattone <b>", "build: the link opens the figure in another browser");
  await guest.click("#goalBtn");
  await guest.click("#chStart");
  check(await guest.waitForFunction(() => !document.getElementById("pvPlay").disabled, null, { timeout: 60000 }).then(() => true, () => false), "build: there too a solution is found for the challenge");
  // the server's figures in the menu of someone who made none
  await guest.goto(url + "?advanced=1");
  const shared = await guest.waitForSelector("#goalGrid .card:nth-child(8)", { timeout: 15000 }).catch(() => null);
  check(!!shared && /dei giocatori/.test(await shared.textContent()) && /Mattone <b>/.test(await shared.textContent()), "build: the server's figure in the menu of another player");
  await shared.click();
  await guest.waitForURL(/goal=mia-/, { timeout: 15000 });
  await guest.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check((await guest.textContent("#goalName")) === "Mattone <b>", "build: and it can be played, with its name");
  // one of the game's own figures, kept on the server too: once in the menu, and its link opens the game's own
  const horns = allGoals.find((g) => g.name === "RockHorns"), hornsCode = encodeFigure(horns.cells);
  onServer.unshift({ title: "Rock n' Roll", code: hornsCode, solution: horns.solution });
  await guest.goto(url + "?advanced=1&goal=mia-" + hornsCode);
  await guest.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check((await guest.textContent("#goalName")) === "Rock n' Roll", "build: the link of a figure the game already has opens the game's own");
  await guest.click("#goalBtn");
  await guest.waitForFunction(() => [...document.querySelectorAll("#goalGrid .card")].some((c) => c.textContent.includes("Mattone")), null, { timeout: 15000 });
  const names = await guest.$$eval("#goalGrid .card__label", (l) => l.filter((e) => e.offsetParent).map((e) => e.textContent));
  check(names.filter((n) => n === "Rock n' Roll").length === 1, `build: a figure of the game kept on the server is in the menu once (${names})`);
  onServer.shift();
  await other.close();

  // «Trova le soluzioni»: every one of them to the server, for a new figure only
  await page.goto(build);
  await ready();
  const solved = (text, p = page) => p.waitForFunction((t) => document.getElementById("solutions").textContent.includes(t), text, { timeout: 60000 }).then(() => true, () => false);
  await page.selectOption("#startFrom", "Cube4x4x4");
  check((await page.isEnabled("#solve")) && (await solved("Il database del gioco ne ha già")), "build: the solutions of the game's figures can be looked for too");
  await page.click("#solve");
  check((await page.textContent("#solve")) === "Ferma" && (await page.inputValue("#title")) === "Cubo 4×4×4", "build: and the figure keeps the game's name");
  await page.click("#solve");
  await page.click("#delete");
  // a figure of the game saved by the name of another one, here and on the server: it goes back to its own
  const squareCode = encodeFigure(allGoals.find((g) => g.name === "Square8x8").cells), wrong = { title: "Stella", code: squareCode, solution: null };
  onServer.unshift(wrong);
  await page.evaluate((f) => {
    localStorage.setItem("kuedro.figures", JSON.stringify([...JSON.parse(localStorage.getItem("kuedro.figures") || "[]"), { ...f, sent: true }]));
    localStorage.setItem("kuedro.build.draft", JSON.stringify({ code: f.code, title: f.title, typed: false }));
  }, wrong);
  await page.reload();
  await ready();
  check((await title()) === "Quadrato 8×8", `build: a figure of the game has the game's name, not the one it was saved by (${await title()})`);
  await page.selectOption("#startFrom", "Square8x8");
  await page.click("#save");
  const mine = async () => (await page.textContent("#mine")).includes("Quadrato 8×8") && !(await page.textContent("#mine")).includes("Stella");
  check((await told("«Quadrato 8×8» salvata")) && (await told("anche sul server")) && (await title()) === "Quadrato 8×8" && wrong.title === "Quadrato 8×8" && (await mine()), `build: and «Salva» puts it right on the server too (${await page.textContent("#status")})`);
  await page.click("#delete");
  onServer.splice(onServer.indexOf(wrong), 1);
  await page.selectOption("#startFrom", "RockHorns");
  await page.click("#solve");
  check((await solved("Trovate tutte: 162 soluzioni sul server, più 94 con il jolly in una forma che non ha.")) && solutions[hornsCode]?.size === 256, `build: «Trova le soluzioni» finds all the 162 and sends them, the 94 with another shape of the jolly apart (${await page.textContent("#solutions")}; ${solutions[hornsCode]?.size})`);
  check(onServer.some((f) => f.code === hornsCode && f.title === "Rock n' Roll") && (await page.isDisabled("#solve")), "build: the figure went to the server too, with its name; nothing else to look for");
  check((await page.textContent("#searchDone")) === "✓ Ricerca completata", "build: it says the search is complete");
  const lines = (text, p = page) => p.waitForFunction((t) => document.getElementById("statsLines").textContent.includes(t), text, { timeout: 30000 }).then(() => true, () => false);
  const horn = searches[hornsCode];
  check((await lines("Soluzioni davvero diverse: 91.")) && (await lines("in 142 il jolly ha la forma di un altro pezzo")) && horn.stats.found === 162 && horn.stats.ms > 0,
    `build: the statistics tell the solutions really different (${await page.textContent("#statsLines")})`);
  // «Azzera soluzioni»: asked twice, then the search starts from the beginning
  await page.click("#clear");
  check((await lines("Per forma del jolly: N 60, P 58, P3D1 13, W 12, I 6, L 6, Z 4, V 2, W3D1 1.")) && (await lines("che il jolly non ha: Y 68, F 22, T 2, E3D2 2.")), "build: and how many for each shape of the jolly");
  check((await page.textContent("#clear")).startsWith("Sicuro?") && solutions[hornsCode].size === 256, "build: «Azzera soluzioni» asks again before doing it");
  await page.click("#clear");
  await page.waitForFunction(() => /^Tolte 256 soluzioni/.test(document.getElementById("status").textContent), null, { timeout: 10000 }).catch(() => {});
  check(!solutions[hornsCode] && !searches[hornsCode] && (await page.isHidden("#clear")) && (await page.isEnabled("#solve")) && (await page.isHidden("#stats")), `build: then the solutions are gone and can be looked for again (${await page.textContent("#status")})`);
  down.outdated = true;
  await page.click("#solve");
  check((await solved("Il server va aggiornato")) && !searches[hornsCode] && (await page.isEnabled("#solve")), "build: a server that would mix the shapes of the jolly gets nothing, it says to update it");
  delete down.outdated;
  // more than the server keeps: the search goes to the end all the same, the others are counted
  down.room = 100;
  await page.fill("#collect", "20");
  const sent = [], note = (r) => { if (r.method() === "POST" && /\/figures\/solutions$/.test(r.url())) sent.push(r.postDataJSON().solutions.length); };
  page.on("request", note);
  await page.click("#solve");
  check((await solved("Trovate tutte: 162 soluzioni (sul server le prime 100)")) && solutions[hornsCode].size === 100, `build: past the most the server keeps, the search goes to the end (${await page.textContent("#solutions")})`);
  page.off("request", note);
  check(sent.every((n) => n <= 20) && sent.filter((n) => n === 20).length > 5, `build: the solutions are sent as many at a time as asked, the last ones at the end (${sent})`);
  check(/Ricerca completata/.test(await page.textContent("#searchDone")), "build: and it is told as complete");
  check(await lines("Soluzioni davvero diverse: 91."), "build: the statistics count also the ones not kept");
  delete down.room;
  delete searches[hornsCode];
  await page.reload();
  await ready();
  check(await page.waitForFunction(() => /da rifare con il metodo nuovo/.test(document.getElementById("searchDone").textContent), null, { timeout: 10000 }).then(() => true, () => false) && (await page.isEnabled("#solve")), "build: searched in the way of before: to be done again, the solutions stay");
  await page.click("#delete");
  // a figure with a great many: the pieces tried are shown, the search is stopped and gone on with in another browser
  await page.goto(build + new URL(link).search);
  await ready();
  await page.check("#watch");
  await page.click("#solve");
  const pieces = await page.waitForFunction(() => document.querySelectorAll("#looking .tries span").length > 5, null, { timeout: 30000 }).then(() => true, () => false);
  check(pieces && /Pezzi messi: \d+ di 13 · [\d.]+ prove/.test(await page.textContent("#looking")), `build: «Mostra la ricerca» shows the pieces placed and the tries (${await page.textContent("#looking")})`);
  check(/Fissi in questo range:[A-Z].*Cambiano:[A-Z]/.test(await page.textContent("#looking")), "build: the pieces of the range are told from the ones that change");
  /** How many times the pieces shown change in 2 seconds. */
  const changes = () => page.evaluate(() => new Promise((done) => {
    let n = 0;
    const eye = new MutationObserver(() => n++);
    eye.observe(document.querySelector("#looking .tries"), { childList: true });
    setTimeout(() => { eye.disconnect(); done(n); }, 2000);
  }));
  await page.selectOption("#watchEvery", "100");
  await page.waitForTimeout(1500); // what a worker is doing ends in the old way
  const often = await changes();
  await page.selectOption("#watchEvery", "5000");
  await page.waitForTimeout(1500);
  const seldom = await changes();
  check(often > 4 && seldom <= 1, `build: the picture changes as often as chosen (in 2 s: ${often} times, then ${seldom})`);
  await page.mouse.click(550, 300);
  check((await count()) === "64 / 64" && (await page.textContent("#solve")) === "Ferma", "build: a tap on the pieces tried changes nothing");
  await page.uncheck("#watch");
  check(!(await page.isVisible("#looking")), "build: without it the cubes are back");
  const code = new URL(link).searchParams.get("goal").slice(4), partsOf = () => searches[code].parts;
  check(await page.waitForFunction(() => /Qui: [\d.]+ prove/.test(document.getElementById("solutions").textContent), null, { timeout: 15000 }).then(() => true, () => false), "build: the work done here shows while it goes on");
  check((await solved("esplorato")) && /Range di combinazioni: \d+ finiti, \d+ in corso, \d+ da fare/.test(await page.textContent("#solutions")), `build: how much was explored, and the ranges (${await page.textContent("#solutions")})`);
  check(/^Ricerca non completata \(esplorato /.test(await page.textContent("#searchDone")), `build: it says the search is not complete (${await page.textContent("#searchDone")})`);
  const second = await browser.newContext({ viewport: { width: 1000, height: 720 } });
  await second.route(DB, fakeDb(allGoals, { first: solutions }));
  await second.route(FIGURES, fakeFigures(onServer, {}, solutions, searches));
  const mate = await second.newPage();
  trackErrors(mate);
  await mate.goto(build + new URL(link).search);
  check(await mate.waitForFunction(() => document.getElementById("solve").textContent === "Riprendi la ricerca", null, { timeout: 30000 }).then(() => true, () => false), "build: another computer finds the search already begun");
  await mate.click("#solve");
  check(await solved("2 postazioni"), "build: two computers at the same search");
  await page.click("#solve");
  check((await solved("Si può riprendere")) && (await page.textContent("#solve")) === "Riprendi la ricerca", "build: «Ferma» ends the search here");
  const done = partsOf().reduce((n, p) => n + p.nodes, 0);
  check(await mate.waitForFunction(() => !/postazioni/.test(document.getElementById("solutions").textContent), null, { timeout: 30000 }).then(() => true, () => false), "build: the other one goes on alone");
  await mate.click("#solve");
  await solved("Si può riprendere", mate);
  check(partsOf().reduce((n, p) => n + p.nodes, 0) > done && partsOf().every((p) => p.done || !p.worker) && solutions[code].size > 100, `build: the work of both is on the server, no part left taken (${solutions[code].size} solutions)`);
  await second.close();
  await page.selectOption("#startFrom", "empty");
  check((await solved("ora sono 0")) && (await page.isDisabled("#solve")), "build: another figure, another search; without 64 cubes it says why not");

  // taken off the list: the cubes stay
  await page.goto(build + new URL(link).search);
  await ready();
  await page.click("#delete");
  check((await count()) === "64 / 64" && !(await page.isVisible("#mine")) && !(await page.isVisible("#delete")), "build: «Elimina» takes it off the list, the cubes stay");

  // the server not answering: kept here, sent the next time the page opens
  down.now = true;
  const errors = current.getStore().errors, before = errors.length;
  await page.fill("#title", "Senza server");
  onServer.length = 0;
  await page.click("#save");
  check((await told("solo in questo browser")) && (await page.textContent("#mine")).includes("Senza server"), "build: without the server it is kept in the browser");
  down.now = false;
  await page.waitForTimeout(100);
  errors.splice(before); // the browser logs the request that failed on purpose
  await page.reload();
  for (let i = 0; i < 50 && !onServer.length; i++) await page.waitForTimeout(100);
  check(onServer[0]?.title === "Senza server", "build: and sent when the page opens again");
  await ctx.close();
});

section("tag", "I tag delle figure: build.html li crea, li dà e li toglie; ⚙ sceglie quali figure sono nel menu, anche in tab", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const cube = allGoals.find((g) => g.name === "Cube4x4x4");
  const slab = [];
  for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 4; z++) slab.push([x, y, z]);
  const slabCode = encodeFigure(slab), cubeCode = encodeFigure(cube.cells);
  const onServer = [], down = {}, book = { tags: ["Origin", "Custom"], figures: {} };
  await ctx.route(DB, fakeDb(allGoals));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  await ctx.route(FIGURES, fakeFigures(onServer, down, {}, {}, book));
  const page = await ctx.newPage();
  trackErrors(page);
  page.on("dialog", (d) => d.accept());
  const said = (text) => page.waitForFunction((t) => document.getElementById("status").textContent.includes(t), text, { timeout: 5000 }).then(() => true, () => false);
  const given = () => page.$$eval("#tags .chip.sel", (l) => l.map((e) => e.textContent).join());
  const until = (f, arg) => page.waitForFunction(f, arg, { timeout: 10000 }).then(() => true, () => false);
  const chip = (tag) => page.click(`#tags .chip:text-is("${tag}")`);
  const openBuild = async () => {
    await page.goto(url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/"));
    await until(() => window.kuedroBuild && document.querySelectorAll("#startFrom option").length > 2 && !document.getElementById("tagAdd").disabled);
  };
  await openBuild();
  check((await page.isDisabled("#tags .chip")) && (await given()) === "", "tags: without a whole figure there is nothing to give a tag to");
  await page.selectOption("#startFrom", "Cube4x4x4");
  check((await given()) === "Origin", "tags: a figure of the Unity database is «Origin»");
  await page.selectOption("#startFrom", "RockHorns");
  check((await given()) === "Custom", "tags: one of ours is «Custom»");
  // a new tag, given at once to the figure being made, which is kept
  await page.evaluate((l) => window.kuedroBuild.load(l), slab);
  await until(() => window.kuedroBuild.check() === "found");
  check((await given()) === "Custom", "tags: and so is a new figure");
  await page.fill("#title", "Mattone");
  await page.fill("#tagName", "Facili");
  await page.click("#tagAdd");
  check((await said("«Facili» dato alla figura")) && (await given()) === "Custom,Facili" && book.figures[slabCode]?.join() === "Custom,Facili", `tags: «Crea tag» makes it and gives it to the figure (${await given()})`);
  check(onServer[0]?.title === "Mattone", "tags: the figure is saved with it");
  await chip("Custom");
  check((await said("«Custom» tolto")) && (await given()) === "Facili", "tags: a tap takes a tag off the figure");
  await page.selectOption("#startFrom", "Cube4x4x4");
  await chip("Origin");
  await until(() => window.kuedroBuild.check() === "found"); // the check of the figure does not wipe the message
  check((await said("almeno un tag")) && (await given()) === "Origin", "tags: a figure keeps at least one");
  await chip("Facili");
  check((await said("«Facili» dato")) && book.figures[cubeCode]?.join() === "Origin,Facili", "tags: the game's figures take tags too");

  // the menu of the game
  const shown = () => page.$$eval("#goalGrid .card", (l) => l.filter((e) => e.offsetParent).map((e) => e.querySelector(".card__label").textContent));
  const openGame = async (query) => {
    await page.goto(url + "?" + query);
    await until(() => window.kuedroTest);
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await until(() => document.querySelectorAll("#goalGrid .card").length === 8);
  };
  await openGame("goal=Cube4x4x4&fresh");
  check((await shown()).length === 8 && !(await page.isVisible("#goalTabs")), "tags: at first the menu is as before, every figure and no tabs");
  await openGame("admin=1&goal=Cube4x4x4&fresh");
  await page.click("#settingsBtn");
  await until(() => document.querySelectorAll("#setTags button").length === 3);
  check((await page.$$eval("#setTags .btn--on", (l) => l.map((e) => e.textContent).join())) === "Origin,Custom,Facili", "tags: the admin has every tag, all on");
  await page.click('#setTags button:text-is("Custom")');
  await page.click("#settingsClose");
  await page.click("#goalBtn");
  let names = await shown();
  check(names.length === 7 && names.includes("Mattone") && !names.includes("Rock n' Roll"), `tags: without «Custom» its figures leave the menu, but for those with another tag (${names})`);
  await openGame("goal=Cube4x4x4&fresh");
  check(await until(() => [...document.querySelectorAll("#goalGrid .card")].filter((e) => e.offsetParent).length === 7), "tags: the simple game follows the admin");
  await openGame("admin=1&goal=Cube4x4x4&fresh");
  await page.click("#settingsBtn");
  await page.click("#setTagTabs");
  await page.click("#settingsClose");
  await page.click("#goalBtn");
  const tabs = () => page.$$eval("#goalTabs button", (l) => l.map((e) => e.textContent + (e.getAttribute("aria-selected") === "true" ? "*" : "")).join());
  check((await tabs()) === "Origin*,Facili" && (await shown()).length === 6, `tags: in tabs, open on that of the figure being played (${await tabs()})`);
  await page.click('#goalTabs button:text-is("Facili")');
  names = await shown();
  check((await tabs()) === "Origin,Facili*" && names.length === 2 && names.includes("Mattone"), `tags: a tab shows its figures alone (${names})`);
  // no server: the last tags it gave
  down.now = true;
  const errors = current.getStore().errors, before = errors.length;
  await openGame("goal=Cube4x4x4&fresh&title=x").catch(() => {});
  check((await tabs()) === "Origin,Facili*", `tags: without the server the last ones known (${await tabs()})`);
  down.now = false;
  await page.waitForTimeout(100);
  errors.splice(before); // the browser logs the requests that failed on purpose
  // thrown away: off every figure, which goes back to its first tag
  await openBuild();
  await page.selectOption("#startFrom", "Cube4x4x4");
  await page.click("#tags .tag__away");
  check((await said("«Facili» eliminato")) && (await given()) === "Origin" && !Object.keys(book.figures).includes(slabCode), "tags: a tag thrown away leaves every figure");
  await ctx.close();
});

section("viewer", "viewer.html, embed.js e pezzi.html", async () => {

  // The 3D viewer (viewer.html): a solution chosen by figure and ID, from the database (answered here,
  // with the stored solution of the pyramid three times)
  {
    const pyr = allGoals.find((g) => g.name === "Pyramid2");
    const asked = [];
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 720 } });
    const page = await ctx.newPage();
    trackErrors(page, /^Il viewer è in /); // the old address, left
    await page.route(DB, fakeDb([{ ...pyr, stored: [pyr.solution, pyr.solution, pyr.solution] }], { log: asked }));
    const viewer = url.replace(/index\.html$/, "viewer.html");
    await page.goto(viewer + "?goal=Pyramid2&id=2");
    await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    const got = await page.evaluate(() => window.kuedroViewer.loaded);
    check(got.where === "database" && got.pieces.length === 13 && got.cells === 64 && asked.includes("SELECT * FROM solutions WHERE goal='Pyramid2' LIMIT 2,1"),
      `viewer: the pyramid's solution ID 2 asked to the database, with its key, and shown (${got.pieces.length} pieces, ${got.cells} cells)`);
    const vlogos = await page.evaluate(() => window.kuedroViewer.logos());
    check(JSON.stringify(vlogos) === '["O"]', `viewer: the Kuedro logo on the square piece (${vlogos})`);
    await page.fill("#solId", "3");
    await page.click("#show");
    await page.waitForFunction(() => document.getElementById("status").classList.contains("err"));
    check(/da 0 a 2/.test(await page.textContent("#status")), "viewer: an ID past the database's solutions is told");
    await page.goto(viewer + "?goal=Square8x8&id=0&db=off");
    await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    check((await page.evaluate(() => window.kuedroViewer.loaded.where)) === "saved", "viewer: without the database the solution saved with the game");
    // a figure of the game itself (not in the database): all its solutions are there, by ID
    {
      const n = asked.length;
      await page.goto(viewer + "?goal=RockHorns&id=161");
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
      const own = await page.evaluate(() => window.kuedroViewer.loaded), said = await page.textContent("#status");
      check(own.where === "saved" && own.cells === 64 && !asked.slice(n).some((q) => /FROM solutions/.test(q)) && /161 di 162/.test(said) && !/database/.test(said), `viewer: the rock horns' last solution, without the database (${said})`);
    }
    // every option in the address, kept there, and the embed panel's link, iframe and script with them
    await page.goto(viewer + "?goal=Pyramid2&id=0&db=off&explode=30&hide=X,T&yaw=40&pitch=20&zoom=1.3&color=2050c0");
    await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    const q = new URL(page.url()).searchParams;
    check(q.get("explode") === "30" && q.get("hide") === "X,T" && q.get("yaw") === "40" && q.get("pitch") === "20" && q.get("zoom") === "1.3" && q.get("color") === "2050c0" && q.get("db") === "off"
      && (await page.$$("#pieces .chip.off")).length === 2 && (await page.inputValue("#explode")) === "30", `viewer: the options in the address are used and kept (${q})`);
    // a colour for one piece: it wins over the one for all, stays in the address, «Azzera colori» takes it away
    {
      const colors = () => page.evaluate(() => window.kuedroViewer.colors());
      const inAddress = () => new URL(page.url()).searchParams.get("piececolors");
      await page.fill('#pieces [data-piece="F"] input', "#00ff00");
      let c = await colors();
      check(c.F === "#00ff00" && c.L === "#2050c0" && inAddress() === "F-00ff00", `viewer: a piece with its own colour, the others as before (F ${c.F}, L ${c.L})`);
      await page.reload();
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
      c = await colors();
      check(c.F === "#00ff00" && c.L === "#2050c0" && (await page.inputValue('#pieces [data-piece="F"] input')) === "#00ff00", "viewer: the piece's colour is there again from the address");
      await page.click("#pieceColorsReset");
      check((await colors()).F === "#2050c0" && inAddress() === null && !(await page.isVisible("#pieceColorsReset")), "viewer: «Azzera colori» gives the piece the others' colour back");
    }
    // the tabs of the panel: one part at a time, a second tap closes it
    {
      const parts = () => page.$$eval("#side > .group:not(#tabs)", (l) => l.filter((e) => e.offsetParent).map((e) => e.id).join());
      const first = await parts();
      await page.click('[data-tab="lookBox"]');
      const second = await parts();
      await page.click('[data-tab="lookBox"]');
      check(first === "piecesBox" && second === "lookBox" && (await parts()) === "", `viewer: the panel's tabs, one open at a time or none (${first}, ${second})`);
    }
    // «Serigrafia»: a print on the sides of the figure, on the pieces that lie there, kept in the address
    {
      const printed = () => page.evaluate(() => window.kuedroViewer.printed()), q = () => new URL(page.url()).searchParams;
      check((await printed()).length === 0 && !(await page.isVisible("#printBox")), "viewer: no print at first");
      await page.click("#printBtn");
      await page.click('#printSides [data-side="front"]');
      const front = await printed();
      check(front.length > 0 && front.length < 13 && q().get("print") === "front", `viewer: the logo on the front, on the pieces seen from there (${front})`);
      await page.selectOption("#printWhat", "text");
      await page.fill("#printText", "CIAO");
      await page.fill("#logoPick", "#2050c0");
      check(q().get("print") === "front~CIAO" && q().get("logocolor") === "2050c0", `viewer: a text and its colour, in the address (${q()})`);
      await page.reload();
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
      await page.click("#printBtn");
      check((await printed()).join() === front.join() && (await page.inputValue("#printText")) === "CIAO" && (await page.inputValue("#logoPick")) === "#2050c0", "viewer: the print is there again from the address");
      await page.click('#printSides [data-side="front"]');
      await page.click("#logoDefault");
      check(!(await printed()).length && q().get("print") === "none" && !q().has("logocolor"), "viewer: no side, no print; «Oro» gives the gold back");
      await page.click('[data-tab="piecesBox"]');
    }
    // as published: /viewer (/viewerTS), where the old address goes with its parameters
    {
      const site = url.replace(/index\.html$/, ""), [game, own] = WEBTS ? ["webTS", "viewerTS"] : ["web", "viewer"];
      const back = page.url();
      await page.goto(`${site}${game}/viewer.html?goal=Pyramid2&id=0&db=off&explode=30`);
      await page.waitForURL(`**/${own}/?**`, { timeout: 15000 }).catch(() => {});
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
      const at = new URL(page.url());
      check(at.pathname === `/${own}/` && at.searchParams.get("goal") === "Pyramid2" && at.searchParams.get("explode") === "30", `viewer: the old address opens the new one (${at.pathname}${at.search})`);
      await page.click("#embedBtn");
      const [link, script] = [await page.inputValue("#embLink"), await page.inputValue("#embScript")];
      check(link.startsWith(`${site}${own}/?goal=`) && script.includes('data-kuedro="viewer"') && script.includes(`${site}${game}/js/embed.js`), "viewer: «Incorpora» gives the new address");
      check((await page.getAttribute("a.nav", "href")) === `../${game}/pezzi.html`, "viewer: the link to the pieces from the new address");
      await page.route(site + "host2.html", (r) => r.fulfill({ contentType: "text/html", body: `<!DOCTYPE html><body><div data-kuedro="viewer" data-goal="Pyramid2" data-db="off"></div><script src="${site}${game}/js/embed.js"></script></body>` }));
      await page.goto(site + "host2.html");
      check((await (await page.waitForSelector("iframe")).getAttribute("src")).startsWith(`${site}${own}/?goal=Pyramid2`), "embed.js: the solutions from the new address");
      await page.goto(back);
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    }
    // a quick drag let go while moving: the figure goes on turning by itself, then stops
    // (the gesture is made inside the page, so its timing does not depend on how busy the test machine is)
    const y0 = await page.evaluate(async () => {
      const c = document.getElementById("view"), ev = (type, x) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: 420, bubbles: true }));
      ev("pointerdown", 500);
      for (let i = 1; i <= 6; i++) { await new Promise((r) => setTimeout(r, 12)); ev("pointermove", 500 + i * 25); }
      ev("pointerup", 650);
      return window.kuedroViewer.view.yaw;
    });
    // the turn goes on with the frames drawn: on a busy machine the first one can come late, so no fixed wait
    await page.waitForFunction((y) => window.kuedroViewer.view.yaw < y - 0.02 || !window.kuedroViewer.flinging(), y0, { timeout: 20000 }).catch(() => {});
    const y1 = await page.evaluate(() => window.kuedroViewer.view.yaw);
    await page.waitForFunction(() => !window.kuedroViewer.flinging(), null, { timeout: 20000 });
    check(y1 < y0 - 0.02, `viewer: a quick drag keeps the figure turning after it is let go (${(y0 - y1).toFixed(3)} rad)`);
    await page.click("#embedBtn");
    const frame = await page.inputValue("#embFrame"), script = await page.inputValue("#embScript");
    check(frame.startsWith("<iframe src=") && frame.includes("ui=0") && frame.includes("hide=X%2CT") && script.includes('data-kuedro="viewer"') && script.includes('data-explode="30"') && script.includes("js/embed.js"),
      "viewer: «Incorpora» gives the iframe and the script with every option");
    // the zoom fixed or within limits, and the live preview at the chosen size
    await page.fill("#embZMin", "0.8");
    // the view settles while the limits are being written (its address is written again): what is typed stays
    await page.evaluate(() => { for (const key of ["ArrowUp", "ArrowDown"]) window.dispatchEvent(new KeyboardEvent("keydown", { key })); });
    await page.waitForTimeout(400);
    check((await page.inputValue("#embZMin")) === "0.8", "viewer: a limit being written is not erased when the view settles");
    await page.fill("#embZMax", "1.5"); await page.dispatchEvent("#embZMax", "change");
    await page.waitForFunction(() => { const p = new URL(location.href).searchParams; return p.get("zoommin") === "0.8" && p.get("zoommax") === "1.5"; }, null, { timeout: 20000 })
      .then(() => check(true, "viewer: zoom limits from «Incorpora», in the address"), () => check(false, `viewer: zoom limits from «Incorpora», in the address (${page.url()})`));
    await page.check("#embZLock"); await page.dispatchEvent("#embZLock", "change");
    const zBefore = await page.evaluate(() => window.kuedroViewer.view.dist);
    await page.mouse.move(150, 650); // outside the panel, over the 3D view
    await page.mouse.wheel(0, -600);
    await page.waitForTimeout(300);
    check((await page.evaluate(() => window.kuedroViewer.view.dist)) === zBefore && (await page.inputValue("#embFrame")).includes("zoomlock=1"), "viewer: a fixed zoom does not change with the wheel, and goes in the iframe");
    await page.fill("#embW", "420"); await page.fill("#embH", "300");
    // the option set last: on a slow machine the preview has already loaded once without it
    await page.waitForFunction(() => (document.getElementById("embPrevFrame").getAttribute("src") || "").includes("zoomlock=1"), null, { timeout: 20000 }).catch(() => {});
    const pv = await page.evaluate(() => { const b = document.getElementById("embPrev"); return [b.offsetWidth, b.offsetHeight, document.getElementById("embPrevFrame").getAttribute("src") || ""]; });
    check(pv[0] === 420 && pv[1] === 300 && pv[2].includes("zoomlock=1") && pv[2].includes("ui=0"), `viewer: the preview at the size chosen, with the options (${pv[0]}×${pv[1]})`);
    await page.uncheck("#embZLock"); await page.dispatchEvent("#embZLock", "change");
    // the script in another page: an iframe with the page alone, no panels
    const host = url.replace(/index\.html$/, "");
    await page.route(host + "host.html", (r) => r.fulfill({ contentType: "text/html", body: `<!DOCTYPE html><body><div data-kuedro="pezzi" data-piece="O" data-width="400" data-height="300"></div><script src="${host}js/embed.js"></script></body>` }));
    await page.goto(host + "host.html");
    const fr = await (await page.waitForSelector("iframe")).contentFrame();
    await fr.waitForFunction(() => window.kuedroPieces?.shown, null, { timeout: 15000 });
    check((await fr.evaluate(() => window.kuedroPieces.shown.current)) === "O" && (await fr.evaluate(() => document.body.classList.contains("bare"))),
      "embed.js: the pieces page in an iframe, the piece of data-piece, without panels");

    // The pieces in 3D (pezzi.html): one at a time, the jolly's forms, all together, a tap opens one
    await page.goto(url.replace(/index\.html$/, "pezzi.html") + "?piece=jolly-W3D1");
    await page.waitForFunction(() => window.kuedroPieces?.shown, null, { timeout: 15000 });
    const items = await page.evaluate(() => window.kuedroPieces.items);
    let sh = await page.evaluate(() => window.kuedroPieces.shown);
    check(items.length === 28 && sh.current === "jolly-W3D1" && sh.cubes === 5 && (await page.$$("#jolly button")).length === 16,
      `pieces: 12 pieces and 16 jolly forms, the one in the address shown (${sh.current})`);
    await page.click("#all");
    sh = await page.evaluate(() => window.kuedroPieces.shown);
    check(sh.current === "tutti" && sh.pieces.length === 28, `pieces: all together (${sh.pieces.length})`);
    const plogos = await page.evaluate(() => window.kuedroPieces.logos());
    check(JSON.stringify(plogos) === '["O"]', `pieces: the Kuedro logo on the square piece only (${plogos})`);
    // background and shadows: the picker and «Ombre», kept in the address
    await page.evaluate(() => { const i = document.getElementById("bgPick"); i.value = "#203040"; i.dispatchEvent(new Event("input")); });
    await page.click("#shadowsBtn");
    await page.waitForFunction(() => { const p = new URL(location.href).searchParams; return p.get("bg") === "203040" && p.get("shadows") === "0"; }, null, { timeout: 20000 })
      .then(() => check(true, "pieces: background colour and shadows off, in the address"), () => check(false, `pieces: background colour and shadows off, in the address (${page.url()})`));
    check((await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === "rgb(32, 48, 64)" && !(await page.evaluate(() => document.getElementById("shadowsBtn").classList.contains("on"))), "pieces: the background shows, «Ombre» off");
    await page.click("#shadowsBtn");
    // «Trasparente» and «Fessure»: bg=none and gap=0, the pieces built again without the groove
    await page.click("#clearBtn");
    await page.fill("#gapRange", "0");
    await page.waitForFunction(() => { const p = new URL(location.href).searchParams; return p.get("bg") === "none" && p.get("gap") === "0"; }, null, { timeout: 20000 })
      .then(() => check(true, "pieces: transparent background and no gaps, in the address"), () => check(false, `pieces: transparent background and no gaps, in the address (${page.url()})`));
    check((await page.evaluate(() => window.kuedroPieces.shown.pieces.length)) === 28 && (await page.isDisabled("#bgPick")), "pieces: rebuilt without gaps, the colour picker off while transparent");
    await page.click("#clearBtn");
    await page.fill("#gapRange", "80");
    await page.waitForFunction(() => new URL(location.href).searchParams.get("gap") === "80", null, { timeout: 20000 })
      .then(() => check(true, "pieces: the «Fessure» slider, gap=80 in the address"), () => check(false, `pieces: the «Fessure» slider, gap=80 in the address (${page.url()})`));
    await page.fill("#gapRange", "50");
    // «Smussatura»: bevel=0..100 in the address (sharp edges at 0)
    await page.fill("#bevelRange", "0");
    await page.waitForFunction(() => new URL(location.href).searchParams.get("bevel") === "0", null, { timeout: 20000 })
      .then(() => check(true, "pieces: the «Smussatura» slider, bevel=0 in the address"), () => check(false, `pieces: the «Smussatura» slider, bevel=0 in the address (${page.url()})`));
    await page.fill("#bevelRange", "50");
    await page.click("#roundBtn");
    await page.waitForFunction(() => new URL(location.href).searchParams.get("round") === "1", null, { timeout: 20000 })
      .then(() => check(true, "pieces: «Tonda», round=1 in the address"), () => check(false, `pieces: «Tonda», round=1 in the address (${page.url()})`));
    await page.click("#roundBtn");
    // «Luce»: intensity and colour in the address, and back from it
    await page.fill("#lightRange", "60");
    await page.evaluate(() => { const i = document.getElementById("lightPick"); i.value = "#ffcc88"; i.dispatchEvent(new Event("input")); });
    const lightSaved = await page.waitForFunction(() => { const p = new URL(location.href).searchParams; return p.get("light") === "60" && p.get("lightcolor") === "ffcc88"; }, null, { timeout: 20000 }).then(() => true, () => false);
    check(lightSaved, `pieces: the light's intensity and colour in the address (${page.url()})`);
    await page.reload();
    await page.waitForFunction(() => window.kuedroPieces?.shown, null, { timeout: 15000 });
    check((await page.inputValue("#lightRange")) === "60" && (await page.inputValue("#lightPick")) === "#ffcc88", "pieces: the light kept after a reload");
    await page.fill("#lightRange", "100");
    // the buttons work once each (each click toggles, no handler added twice)
    await page.click("#spin"); await page.click("#spin");
    check(!(await page.evaluate(() => document.getElementById("spin").classList.contains("on"))), "pieces: «Gira» on and off again");
    // inertia is an option: «Inerzia» turns it off, and the address says so
    check(await page.evaluate(() => document.getElementById("inertiaBtn").classList.contains("on")), "pieces: inertia on by default");
    await page.click("#inertiaBtn");
    await page.waitForFunction(() => new URL(location.href).searchParams.get("inertia") === "0", null, { timeout: 20000 }).then(() => check(true, "pieces: «Inerzia» off, inertia=0 in the address"), () => check(false, "pieces: «Inerzia» off, inertia=0 in the address"));
    await page.click("#inertiaBtn");
    // one colour for all: the picker shows only then, and its colour goes to the pieces and the buttons
    check(!(await page.isVisible("#colorPick")), "pieces: no colour picker while the pieces have their own colours");
    await page.click("#colors");
    check(await page.isVisible("#colorPick"), "pieces: the colour picker shows with one colour");
    await page.evaluate(() => { const i = document.getElementById("colorPick"); i.value = "#2050c0"; i.dispatchEvent(new Event("input")); });
    const sw = await page.evaluate(() => getComputedStyle(document.querySelector("#pieces button i")).backgroundColor);
    check(sw === "rgb(32, 80, 192)", `pieces: the chosen colour on the pieces (${sw})`);
    await page.click("#colors");
    const at = await page.evaluate(() => window.kuedroPieces.at("F"));
    await page.mouse.click(at.x, at.y);
    sh = await page.evaluate(() => window.kuedroPieces.shown);
    check(sh.current === "F" && sh.pieces.length === 1, `pieces: a tap on one shows it alone (${sh.current})`);
    await ctx.close();
  }
  // the logo is drawn whole and by itself (nobody touches the page): gold lines on the far and on the near half of the
  // top face of a dark square piece, and lines only, not a plain plate
  {
    const ctx = await browser.newContext({ viewport: { width: 500, height: 400 } });
    const page = await ctx.newPage();
    trackErrors(page);
    await page.goto(url.replace(/index\.html$/, "pezzi.html?piece=O&ui=0&color=202020&shadows=0&yaw=45&pitch=70"));
    const goldRows = () => page.evaluate(() => {
      const c = document.querySelector("canvas"), t = document.createElement("canvas");
      t.width = c.width; t.height = c.height;
      const g = t.getContext("2d");
      g.drawImage(c, 0, 0);
      const d = g.getImageData(0, 0, t.width, t.height).data;
      const gold = (from, to, min = 80) => { let n = 0; for (let i = from * t.width * 4; i < to * t.width * 4; i += 4) if (d[i] > min && d[i + 2] < d[i] * 0.78) n++; return n; };
      return { far: gold(100, 190), near: gold(205, 290), bright: gold(100, 290, 180) };
    });
    let rows;
    for (let i = 0; i < 40; i++) { rows = await goldRows(); if (rows.near > 200 && rows.far > 200) break; await page.waitForTimeout(100); }
    check(rows.far > 200 && rows.near > 200 && rows.far < 4000, `pieces: the logo drawn whole on the square piece (${JSON.stringify(rows)})`);
    check(rows.bright > 300, `pieces: the logo shines, brighter than its plain gold (${rows.bright})`);
    await ctx.close();
  }
  // A browser without WebGL: /web goes to /webTS (same page, same parameters), and /webTS plays there
  {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
    await ctx.addInitScript(noWebGL);
    await ctx.route("**/webTS/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>webTS</title>" }));
    const page = await ctx.newPage();
    for (const p of ["index.html?goal=Pyramid2", "viewer.html?goal=Pyramid2&id=0&db=off", "pezzi.html?piece=F"]) {
      await page.goto(url.replace(/index\.html$/, p));
      if (WEBTS) {
        // this is /webTS: it draws with the 2D canvas, no message and no redirect
        const ok = await page.waitForFunction(() => (document.querySelector("#tray .card") || window.kuedroViewer || window.kuedroPieces) && !document.getElementById("webglError"), null, { timeout: 10000 }).then(() => true, () => false);
        check(ok && !page.url().includes("/webTS/"), `no WebGL: ${p.split("?")[0]} works without WebGL`);
      } else {
        await page.waitForURL("**/webTS/**", { timeout: 5000 }).catch(() => {});
        const to = new URL(page.url()), want = p.split("?")[0];
        check(to.pathname.endsWith("/webTS/" + want) && to.search === "?" + p.split("?")[1], `no WebGL: ${want} goes to /webTS with its parameters (${to.pathname}${to.search})`);
      }
    }
    // the page that makes new figures has its own two addresses
    if (!WEBTS) {
      await ctx.route("**/buildTS/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>buildTS</title>" }));
      await page.goto(url.replace(/index\.html$/, "build/?goal=mia-x"));
      await page.waitForURL("**/buildTS/**", { timeout: 5000 }).catch(() => {});
      check(new URL(page.url()).pathname === "/buildTS/" && page.url().endsWith("?goal=mia-x"), `no WebGL: /build goes to /buildTS with its parameters (${page.url()})`);
      await ctx.route("**/viewerTS/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>viewerTS</title>" }));
      await page.goto(url.replace(/index\.html$/, "viewer/?goal=Pyramid2"));
      await page.waitForURL("**/viewerTS/**", { timeout: 5000 }).catch(() => {});
      check(new URL(page.url()).pathname === "/viewerTS/" && page.url().endsWith("?goal=Pyramid2"), `no WebGL: /viewer goes to /viewerTS with its parameters (${page.url()})`);
    }
    await ctx.close();
  }
});

section("grafici", "stats.html: i grafici di una ricerca, postazioni, percorso, indirizzo", async () => {
  const db = searchDatabase(), ctx = await browser.newContext({ viewport: { width: 390, height: 800 } }), asked = [];
  await ctx.route(DB, (r) => {
    const sql = Buffer.from(r.request().postDataJSON().query, "base64").toString();
    asked.push(sql);
    return r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: serverAnswer(db, sql) });
  });
  const page = await ctx.newPage();
  trackErrors(page);
  await page.goto(url.replace(/index\.html$/, "stats/") + "?goal=" + encodeURIComponent("Città"));
  await page.waitForSelector("#path .bar", { timeout: 10000 });
  check((await page.textContent("#stationsTitle")) === "Ci hanno lavorato 3 postazioni" && (await page.$$("#stations .station")).length === 3, "charts: how many stations worked on the search, a bar each");
  check((await page.$$("#path .bar")).length === 20 && /30 tratti esplorati non ne hanno/.test(await page.textContent("#pathNote")) && (await page.isHidden("#pathKey")), "charts: the solutions are in the first 40% of the way: " + (await page.textContent("#pathNote")));
  check(/primo 20%/.test(await page.textContent("#growNote")), "charts: where half of them are");
  await page.focus("#path svg");
  await page.keyboard.press("ArrowRight");
  check(/^200 soluzioni/.test(await page.textContent(".tip")), "charts: the values of a column with the arrow keys: " + (await page.textContent(".tip")));
  await page.selectOption("#measure", "tries");
  check(new URL(page.url()).searchParams.get("by") === "tries", "charts: the measure of the way is in the address");
  await page.selectOption("#goal", "Onda");
  await page.waitForFunction(() => /1 postazione$/.test(document.getElementById("stationsTitle").textContent));
  check(/non finita/.test(await page.textContent("#tiles")) && new URL(page.url()).searchParams.get("goal") === "Onda", "charts: another figure, not finished");
  check((await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) && asked.every((q) => /^SELECT /.test(q)), "charts: they fit a phone, and the page only reads");
  await ctx.close();
});

section("database", "db.html: stato del server, tabelle, colonne e righe a pagine", async () => {
  const VERSION = "https://kuedro.myqnapcloud.com:3004/version", headers = { "Access-Control-Allow-Origin": "*" };
  const db = sampleDatabase(130), server = { up: true, updated: true, database: true }, asked = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.route(VERSION, (r) => !server.up ? r.abort() : server.updated
    ? r.fulfill({ headers, json: { version: "1.0.0", commit: "abc1234", date: "2026-12-25T10:00:00+01:00", started: "2026-12-25T12:00:00Z", node: "22.0.0" } })
    : r.fulfill({ status: 404, headers, body: "Cannot GET /version" }));
  await ctx.route(DB, (r) => {
    if (!server.up) return r.abort();
    if (!server.database) return r.fulfill({ status: 500, headers, body: "SQLITE_CORRUPT" });
    const sql = Buffer.from(r.request().postDataJSON().query, "base64").toString();
    asked.push(sql);
    return r.fulfill({ headers, json: serverAnswer(db, sql) });
  });
  const page = await ctx.newPage();
  trackErrors(page);
  const at = url.replace(/index\.html$/, "db/"); // as published: next to /web
  const range = (text) => page.waitForFunction((t) => document.getElementById("range").textContent === t, text, { timeout: 10000 }).then(() => true, () => false);
  const firstCell = () => page.textContent("#grid tbody tr:first-child td");
  await page.goto(at + "?table=solutions");
  check(await range("1–50 di 130"), "database: the first 50 rows of the table in the address, with how many there are: " + (await page.textContent("#range")));
  check(/^Connesso/.test(await page.textContent("#state")) && /1\.0\.0 · commit abc1234/.test(await page.textContent("#program")) && /^3\.\d+/.test(await page.textContent("#sqlite")),
    `database: connected, version of the program and of SQLite (${await page.textContent("#program")}; ${await page.textContent("#sqlite")})`);
  await page.waitForFunction(() => !/conto/.test(document.getElementById("tables").textContent));
  const names = await page.$$eval("#tables button b", (l) => l.map((b) => b.textContent));
  check(names.join() === "figures,pairs,solutions,titles", "database: the tables and the views: " + names);
  check((await page.$$eval("#columns th", (l) => l.map((x) => x.textContent))).join() === "goal,hash_X", "database: the columns of the table");
  await page.click("#next");
  check((await range("51–100 di 130")) && (await firstCell()) === "goal 51", "database: the next page");
  await page.click("#next");
  check((await range("101–130 di 130")) && (await page.isDisabled("#next")), "database: the end of the table");
  await page.click("#prev");
  check((await range("51–100 di 130")) && (await firstCell()) === "goal 51", "database: back by a page");
  await page.click("#last");
  check((await range("81–130 di 130")) && (await firstCell()) === "goal 81", "database: the last rows, in order");
  await page.fill("#jumpTo", "61");
  await page.press("#jumpTo", "Enter");
  check((await range("61–110 di 130")) && (await firstCell()) === "goal 61", "database: straight to a row");
  await page.reload();
  check((await range("61–110 di 130")) && (await firstCell()) === "goal 61", "database: a reload stays there");
  const filter = async (column, text) => { await page.fill(`#grid input[name="${column}"]`, text); await page.press(`#grid input[name="${column}"]`, "Enter"); };
  await filter("goal", "goal 1");
  check((await range("1–42 di 42 con i filtri")) && (await firstCell()) === "goal 1", "database: a filter on a column keeps the rows with that text, and counts them: " + (await page.textContent("#range")));
  await filter("hash_X", "1 21");
  check((await range("1–1 di 1 con i filtri")) && (await firstCell()) === "goal 121", "database: two filters together; in a hash the numbers are cells");
  await page.reload();
  check((await range("1–1 di 1 con i filtri")) && (await page.inputValue('#grid input[name="hash_X"]')) === "1 21", "database: the filters are in the address");
  await filter("goal", "boh");
  await page.waitForFunction(() => /Nessuna riga/.test(document.getElementById("rowsNote").textContent));
  check((await page.$$("#grid tbody tr")).length === 0 && (await page.isVisible('#grid input[name="goal"]')), "database: no rows for the filters, that stay to be changed");
  await page.click("#noFilters");
  check((await range("1–50 di 130")) && (await page.inputValue('#grid input[name="goal"]')) === "" && !page.url().includes("filter"), "database: «Togli tutti i filtri» gives all the rows back");
  await filter("goal", "goal 1");
  await page.click("#tables button:has-text('figures')");
  check(await range("1–2 di 2"), "database: another table, without those filters");
  check((await page.textContent("#grid tbody")).includes("Città 🤘 <b>") && (await page.$$("#grid tbody .null")).length === 1, "database: accents, emoji, markup and NULL show as they are");
  check(asked.every((sql) => sql.startsWith("SELECT ")), "database: only SELECTs are asked");
  await ctx.close();

  // a server not updated, a database that fails, a server that is off and comes back (errors in the console are expected)
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx2.route(VERSION, (r) => server.up ? r.fulfill({ status: 404, headers, body: "" }) : r.abort());
  await ctx2.route(DB, (r) => !server.up ? r.abort() : server.database
    ? r.fulfill({ headers, json: serverAnswer(db, Buffer.from(r.request().postDataJSON().query, "base64").toString()) }) : r.fulfill({ status: 500, headers, body: "" }));
  const phone = await ctx2.newPage();
  const state = (re) => phone.waitForFunction((s) => new RegExp(s).test(document.getElementById("state").textContent), re, { timeout: 10000 }).then(() => true, () => false);
  server.up = false;
  await phone.goto(at);
  check((await state("non risponde")) && (await phone.isVisible("#help")) && !(await phone.isVisible("#content")), "database: a server that is off is told");
  server.up = true;
  server.database = false;
  await phone.click("#again");
  check(await state("il database no"), "database: a database that does not answer is told");
  server.database = true;
  await phone.click("#again");
  check((await state("^Connesso")) && /Riavvia il Docker/.test(await phone.textContent("#program")), "database: a server not updated says so, and the rest works");
  await phone.waitForSelector("#grid tbody tr");
  check(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "database: on a phone the page is not wider than the screen");
  await ctx2.close();
});

async function run() {
  const args = process.argv.slice(2);
  if (args.includes("--list")) {
    for (const s of sections) console.log(s.name.padEnd(16) + s.what);
    return;
  }
  const picked = args.length ? sections.filter((s) => args.some((a) => s.name === a || s.name.startsWith(a + "-") || s.name.startsWith(a))) : sections;
  if (!picked.length) {
    console.error(`No section matches ${args.join(" ")}. Sections: ${sections.map((s) => s.name).join(", ")}`);
    process.exit(2);
  }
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

await run();
