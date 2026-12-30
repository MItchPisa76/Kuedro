import { check, open, section, solveWithHints } from "./harness.mjs";

/** Google's script, never the real one: the events stay in dataLayer. */
const google = (ctx, asked) => ctx.route(/googletagmanager|google-analytics/, (r) => { asked.push(r.request().url()); return r.fulfill({ contentType: "text/javascript", body: "document.cookie='_ga=1; path=/';" }); });
const events = (page) => page.evaluate(() => (window.dataLayer ?? []).map((a) => [...a]).filter((a) => a[0] === "event").map(([, name, p]) => ({ name, ...p })));
const told = (page, name) => page.waitForFunction((n) => (window.dataLayer ?? []).some((a) => a[0] === "event" && a[1] === n), name, { timeout: 15000 }).then(() => true, () => false);

section("statistiche", "Google Analytics: la domanda, niente prima del sì, gli eventi di una partita, il no", async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 800 }, hasTouch: true }, "?goal=Cube4x4x4&shadows=0");
  const asked = [];
  await google(ctx, asked);
  check(await page.isHidden("#consent"), "stats: without an ID nobody is asked");
  await page.goto(page.url() + "&ga=G-TEST");
  await page.waitForSelector("#consent:not(.hidden)");
  const box = async (id) => { const b = await page.locator(id).boundingBox(); return `${Math.round(b.width)}x${Math.round(b.height)}`; };
  check((await box("#consentYes")) === (await box("#consentNo")), "stats: yes and no are the same size");
  const was = page.viewportSize();
  for (const [width, height] of [[320, 568], [844, 390], [820, 1180], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const inside = await page.$$eval("#consent, #consent button, #consent a", (all) => all.every((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    check(inside, `stats: the question fits ${width}x${height}`);
  }
  await page.setViewportSize(was);
  await page.click("#consentClose");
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
  await page.click("#againSame");
  await told(page, "level_start");
  const after = await events(page);
  check(after.find((e) => e.name === "level_next")?.next_choice === "same" && after.at(-1).name === "level_start", "stats: the choice after the end, and a new start");

  await page.goto(new URL("privacy.html?ga=G-TEST", page.url()).href);
  await page.waitForSelector("#statsNo");
  check(/hai accettato/.test(await page.textContent("#stats p")) && !/banner/.test(await page.textContent("main")), "stats: «Privacy e cookie» tells them");
  await page.click("#statsNo");
  check(!(await ctx.cookies()).length && /niente statistiche/.test(await page.textContent("#stats p")), "stats: a no later deletes the cookies");
  await ctx.close();
});
