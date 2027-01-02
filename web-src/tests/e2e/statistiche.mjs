import { check, open, section, solveWithHints } from "./harness.mjs";
import { Game } from "../../js/game.js";
import { LEVEL } from "../../js/level-data.js";

const PIECES = new Game(LEVEL).pieces.map((p) => p.name);
/** Google's script, never the real one: the events stay in dataLayer. */
const google = (ctx, asked) => ctx.route(/googletagmanager|google-analytics/, (r) => { asked.push(r.request().url()); return r.fulfill({ contentType: "text/javascript", body: "document.cookie='_ga=1; path=/';" }); });
const events = (page) => page.evaluate(() => (window.dataLayer ?? []).map((a) => [...a]).filter((a) => a[0] === "event").map(([, name, p]) => ({ name, ...p })));
const told = (page, name) => page.waitForFunction((n) => (window.dataLayer ?? []).some((a) => a[0] === "event" && a[1] === n), name, { timeout: 15000 }).then(() => true, () => false);

section("statistiche", "Google Analytics: la domanda, niente prima del sì, gli eventi di una partita, il no", async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 800 }, hasTouch: true }, "?goal=Cube4x4x4&shadows=0");
  const asked = [];
  await google(ctx, asked);
  const times = []; // sent to the game's server
  await ctx.route("**/times", (r) => {
    if (r.request().method() === "POST") times.push(r.request().postDataJSON());
    return r.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" } });
  });
  check(await page.isHidden("#consent"), "stats: without an ID nobody is asked");
  await page.goto(page.url() + "&ga=G-TEST");
  await page.waitForSelector("#consent:not(.hidden)");
  const box = async (id) => { const b = await page.locator(id).boundingBox(); return `${Math.round(b.width)}x${Math.round(b.height)}`; };
  check((await box("#consentYes")) === (await box("#consentNo")), "stats: yes and no are the same size");
  const was = page.viewportSize();
  /** Each of these is there, whole, and a tap in its middle reaches it. */
  const reach = (selectors) => page.evaluate((all) => all.filter((sel) => {
    const e = document.querySelector(sel), r = e.getBoundingClientRect();
    return !(r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)));
  }), selectors);
  const question = ["#consentYes", "#consentNo", "#consentClose", "#consent a"];
  for (const [width, height] of [[320, 568], [360, 640], [844, 390], [820, 1180], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    await page.click("#goalBtn");
    const inMenu = await reach([...question, "#chStart", "#goalClose", "#goalGrid .card"]);
    await page.click("#chStart");
    const inDialog = await reach([...question, "#pvPlay", "#pvClose"]);
    await page.evaluate(() => document.getElementById("pvMore").scrollIntoView({ block: "center" }));
    inDialog.push(...await reach(["#pvMore"]));
    await page.evaluate(() => { document.getElementById("previewPanel").scrollTop = 0; });
    await page.click("#pvClose");
    const inGame = await reach([...question, "#tray .card", "#hint"]);
    check(![...inMenu, ...inDialog, ...inGame].length, `stats: at ${width}x${height} the question hides nothing: ${inMenu} | ${inDialog} | ${inGame}`);
  }
  await page.setViewportSize(was);
  await page.click("#consentClose");
  check(await page.evaluate(() => new Promise((r) => setTimeout(() => r(document.getElementById("ui").getBoundingClientRect().bottom === innerHeight), 300))), "stats: answered, the game has the whole screen again");
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  check((await page.isHidden("#consent")) && !asked.length && !(await ctx.cookies()).length, "stats: closed is a no: not asked again, nothing of Google");

  await page.evaluate(() => localStorage.removeItem("kuedro.stats.consent"));
  await page.reload();
  await page.click("#consentYes");
  await page.waitForFunction(() => document.cookie.includes("_ga="));
  check(asked.length === 1 && asked[0].endsWith("gtag/js?id=G-TEST"), "stats: the script only after the yes");
  const commands = await page.evaluate(() => window.dataLayer.map((a) => [...a]).filter((a) => a[0] !== "event").map(([name, a, b]) => ({ name, a, b })));
  const { a: set } = commands.find((c) => c.name === "set");
  check(commands.map((c) => c.name).join() === "consent,set,js,config" && commands[0].b.ad_storage === "denied", "stats: the settings come before Google's tag starts, no advertising");
  check(!set.page_location.includes("?") && set.allow_google_signals === false, "stats: the address without its parameters");

  await page.click("#goalBtn");
  await page.click("#chStart");
  await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return !p.busy && p.solution; }, null, { timeout: 10000 });
  while (+(await page.textContent("#pvCount")) > 11) await page.click("#pvLess");
  while (+(await page.textContent("#pvCount")) < 11) await page.click("#pvMore");
  await page.click("#pvPlay");
  check(await told(page, "level_start"), "stats: a challenge starts");
  await page.waitForFunction(() => sessionStorage.length && Object.values(sessionStorage).some((v) => v.includes('"play":{')), null, { timeout: 10000 }).catch(() => {});
  await page.reload();
  check(await told(page, "level_return"), "stats: found again after a reload");
  await solveWithHints(page);
  check(await told(page, "level_win"), "stats: finished");
  const all = await events(page), win = all.find((e) => e.name === "level_win"), pieces = all.filter((e) => e.name === "piece_placed");
  check(win?.pieces_start === "11" && win.pieces_placed === "13" && win.hints >= 2 && win.level_name === "Cube4x4x4" && win.play_mode === "challenge" && win.controls === "gesti", "stats: with how many pieces it started: " + JSON.stringify(win));
  check(pieces.length === 2 && all.filter((e) => e.name === "level_start").length === 0, "stats: each piece put in place, no second start: " + all.map((e) => e.name));
  check(!times.length, "stats: a game finished with hints sends no time to our server");
  const done = await page.evaluate((names) => names.map((n) => [n, window.kuedroTest.piece(n)]), PIECES);
  await page.click("#againSame");
  await told(page, "level_start");
  const after = await events(page);
  check(after.find((e) => e.name === "level_next")?.next_choice === "same" && after.at(-1).name === "level_start", "stats: the choice after the end, and a new start");

  // the two pieces missing put where they were, one at a time, without hints
  for (const [name, { pos, rot }] of done) {
    if (await page.evaluate((n) => window.kuedroTest.piece(n).onBoard, name)) continue;
    await page.evaluate(([n, p, r]) => window.kuedroTest.put(n, p, r), [name, pos, rot]);
    await page.waitForTimeout(300);
  }
  for (let i = 0; i < 150 && !times.length; i++) await page.waitForTimeout(100); // as long as told() waits: a busy machine draws a frame in seconds
  check(times.length === 1 && times[0].code.startsWith("4x4x4-") && times[0].missing === 2 && Number.isInteger(times[0].seconds) && Object.keys(times[0]).length === 3, "stats: without hints its time goes to our server, and nothing else: " + JSON.stringify(times) + " " + JSON.stringify((await events(page)).at(-1)));

  await page.goto(new URL("privacy.html?ga=G-TEST", page.url()).href);
  await page.waitForSelector("#statsNo");
  check(/hai accettato/.test(await page.textContent("#stats p")) && !/banner/.test(await page.textContent("main")), "stats: «Privacy e cookie» tells them");
  await page.click("#statsNo");
  check(!(await ctx.cookies()).length && /niente statistiche/.test(await page.textContent("#stats p")), "stats: a no later deletes the cookies");
  await ctx.close();
});
