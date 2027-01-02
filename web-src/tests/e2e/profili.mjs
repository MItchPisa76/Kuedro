import { DB, PROFILES, SHARED, allGoals, browser, check, open, section, trackErrors, url } from "./harness.mjs";
import { fakeDb, fakeProfiles } from "../fake-db.mjs";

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
  check(JSON.stringify(rows) === JSON.stringify(["keys", "sens", "reset"]) && (await page.isVisible("#profileBar")), `profile: the reduced panel shows only its rows, and the keys (${rows})`);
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
