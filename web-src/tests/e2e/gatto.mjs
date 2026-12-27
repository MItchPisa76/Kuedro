import { check, open, section, settle, url } from "./harness.mjs";

section("gatto", "Il gatto: le modalità, ↶, scacciarlo con e senza danni permanenti, ⚙", async () => {
  const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } }, "?goal=Cube4x4x4&shadows=0&catMode=zampata");
  const board = () => page.evaluate(() => window.kuedroTest.onBoard());
  const cat = () => page.evaluate(() => window.kuedroTest.cat());
  const until = (what, arg) => page.waitForFunction(what, arg, { timeout: 30000, polling: "raf" }).then(() => true, () => false);
  const visible = () => until(() => window.kuedroTest.cat().visible);
  const struck = (n = 1) => until((k) => window.kuedroTest.cat().hit >= k, n);
  const gone = () => until(() => !window.kuedroTest.cat().here);
  const wait = (s) => page.evaluate((n) => window.kuedroTest.waited(n), s);
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const lay = async () => { await page.evaluate(() => window.kuedroTest.layStored(["T", "X", "Y"])); await settle(page); };
  /** A touch on the cat, where it is at that moment. */
  const touchCat = () => page.evaluate(() => {
    const { x, y } = window.kuedroTest.cat().at, o = { clientX: x, clientY: y, bubbles: true, pointerId: 1, isPrimary: true };
    for (const type of ["pointerdown", "pointerup"]) document.getElementById("view").dispatchEvent(new PointerEvent(type, o));
  });
  const set = async (click) => { await page.click("#settingsBtn"); await page.click(click); await page.click("#settingsClose"); };

  await wait(1000);
  await frames();
  check(!(await cat()).here, "cat: with no piece placed it does not come");
  await lay();
  const before = await board();
  await wait(100);
  await frames();
  check(!(await cat()).here, "cat: not before its time");
  await wait(1000);
  check(await visible(), "cat: after a while with no move it comes");
  check((await struck()) && (await board()) !== before && (await page.textContent("#toast")).includes("gatto"), "cat: it throws the pieces about, and it is told");
  check((await gone()) && !(await cat()).visible, "cat: then it goes away");
  const after = await board();
  await wait(1000);
  await frames();
  check(!(await cat()).here && after === (await board()), "cat: it does not come again until the player moves");
  await page.click("#undo");
  check((await board()) === before, "cat: one ↶ puts every piece back");

  await settle(page);
  await wait(1000);
  await visible();
  await page.mouse.click(30, 400);
  check((await cat()).fled && (await gone()) && (await board()) === before, "cat: a touch before it strikes sends it away, the pieces as they were");

  // its section in ⚙: every option, the switch at the top right
  {
    await page.click("#settingsBtn");
    const at = await page.evaluate(() => {
      const box = document.getElementById("plugin-gatto"), b = box.getBoundingClientRect(), c = document.getElementById("setCat").getBoundingClientRect();
      return { right: b.right - c.right, top: c.top - b.top, half: b.width / 2, rows: [...box.querySelectorAll(".setrow")].map((r) => r.dataset.set).join() };
    });
    check(at.rows === "cat,catAfter,catMode,catPermanent" && at.right < 40 && at.top < 30, `cat: a section in ⚙ with all its options, «Abilita» at the top right (${JSON.stringify(at)})`);
    await page.click("#settingsClose");
  }

  // one piece at a time, a wash in between; a touch on the cat puts the figure back
  const buttons = await page.$$eval("#setCatMode button", (bs) => bs.map((b) => b.dataset.v));
  check(String(buttons) === String(["caso", ...(await cat()).modes]), `cat: a button in ⚙ for each mode (${buttons})`);
  await set("#setCatMode [data-v=uno]");
  await lay(); // a change of the game: it may come again
  await wait(1000);
  check((await struck()) && (await cat()).hit === 1 && (await until(() => window.kuedroTest.cat().grooming)), "cat: «uno» throws one piece, then washes");
  await page.mouse.click(30, 400);
  check(!(await cat()).fled, "cat: once it has struck, a touch elsewhere does not send it away");
  check((await struck(2)) && (await cat()).hit === 2, "cat: then another piece");
  await until(() => window.kuedroTest.cat().grooming);
  await touchCat();
  check((await cat()).fled && (await board()) === before && (await page.textContent("#toast")).includes("com'era"), "cat: a touch on it sends it away, the figure as before");
  await gone();

  // everything, then it plays until the pieces are back; with lasting damage they stay where they are
  await set("#setCatMode [data-v=tutto]");
  await set("#setCatPermanent");
  await lay();
  await wait(1000);
  await struck();
  const placed = before.split("|").length;
  check((await cat()).hit === placed, `cat: «tutto» throws every piece (${(await cat()).hit} of ${placed})`);
  check(await until(() => ["U", "W", "Z", "V", "N", "F", "L", "P", "O", "Jolly"].some((n) => window.kuedroTest.reaction(n)?.kind === "play")), "cat: it plays with the pieces round the figure");
  const thrown = await board();
  await page.evaluate(() => window.kuedroTest.sendAway());
  check((await cat()).fled && (await board()) === thrown, "cat: sent away with lasting damage, the pieces stay out");
  await gone();
  await page.click("#undo");
  check((await board()) === before, "cat: ↶ puts them back all the same");
  await settle(page);
  await wait(1000);
  await struck();
  await page.click("#undo");
  check((await gone()) && (await board()) === before, "cat: the pieces back in the figure, it stops playing and goes");

  await set("#setCat");
  await lay();
  await wait(1000);
  await frames();
  check(!(await cat()).here && (await page.evaluate(() => window.kuedroTest.settings().cat)) === false, "cat: switched off in ⚙ it does not come");
  await ctx.close();

  // a challenge: the pieces laid at its start are fixed, the cat never touches them in any mode
  {
    const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } }, "?goal=Cube4x4x4&shadows=0");
    const at = (names) => page.evaluate((ns) => JSON.stringify(ns.map((n) => window.kuedroTest.piece(n))), names);
    const cat = () => page.evaluate(() => window.kuedroTest.cat());
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await page.click("#chStart");
    await page.waitForFunction(() => window.kuedroTest.preview().solution && !window.kuedroTest.preview().busy, null, { timeout: 15000 });
    await page.click("#pvPlay");
    await settle(page);
    const fixed = await page.evaluate(() => window.kuedroTest.locked()), start = await at(fixed);
    await page.evaluate(() => window.kuedroTest.waited(1000));
    await page.waitForTimeout(500);
    check(fixed.length > 0 && !(await cat()).here, `cat: with only the fixed pieces of a challenge it does not come (${fixed.length})`);
    for (const mode of (await cat()).modes) {
      await page.click("#settingsBtn");
      await page.click(`#setCatMode [data-v=${mode}]`);
      await page.click("#settingsClose");
      const mine = await page.evaluate((ns) => {
        const t = window.kuedroTest, free = ["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O"].filter((n) => !ns.includes(n));
        for (const n of free) { t.inFigure(n); if (t.piece(n).state === "ok") return n; }
        return null;
      }, fixed);
      await page.evaluate(() => window.kuedroTest.waited(1000));
      await page.waitForFunction(() => window.kuedroTest.cat().hit > 0, null, { timeout: 20000 }).catch(() => {});
      check((await cat()).hit === 1 && (await page.evaluate((n) => window.kuedroTest.piece(n).state, mine)) !== "ok" && (await at(fixed)) === start,
        `cat: «${mode}» throws the player's piece (${mine}), not the fixed ones`);
      await page.evaluate(() => window.kuedroTest.sendAway());
      await page.waitForFunction(() => !window.kuedroTest.cat().here, null, { timeout: 20000 }).catch(() => {});
      check((await at(fixed)) === start && (await page.evaluate((n) => window.kuedroTest.piece(n).state, mine)) === "ok", `cat: «${mode}» sent away, the fixed pieces still there and the player's one back`);
    }
    await ctx.close();
  }

  // the cat in a profile: set in the admin version, kept, and what the simple game plays; its row shows when ticked
  {
    const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } }, "?goal=Cube4x4x4&shadows=0&admin=1");
    const go = async (q) => { await page.goto(url + q); await page.waitForSelector("#tray .card", { state: "attached" }); if (await page.isVisible("#goalPanel")) await page.click("#goalClose"); };
    const now = () => page.evaluate(() => { const { cat, catAfter, catMode, catPermanent } = window.kuedroTest.settings(); return [cat, catAfter, catMode, catPermanent].join(); });
    await go("?goal=Cube4x4x4&admin=1");
    await page.click("#settingsBtn");
    await page.click("#setCatMode [data-v=uno]");
    await page.click("#setCatPermanent");
    await page.$eval("#setCatAfter", (el) => { el.value = 60; el.dispatchEvent(new Event("input")); });
    await page.check('.setrow[data-set="cat"] .admin__pick');
    await go("?goal=Cube4x4x4");
    await page.click("#settingsBtn");
    check((await now()) === "true,60,uno,true" && (await page.isVisible("#setCat")) && !(await page.isVisible("#setCatMode")), `cat: the profile keeps its options, and shows the row ticked (${await now()})`);
    await go("?goal=Cube4x4x4&admin=1");
    await page.click("#settingsBtn");
    await page.click("#setCat");
    await go("?goal=Cube4x4x4");
    check((await now()) === "false,60,uno,true", `cat: switched off in the profile (${await now()})`);
    await go("?goal=Cube4x4x4&admin=1");
    await page.click("#settingsBtn");
    await page.click("#setCat");
    await go("?goal=Cube4x4x4");
    check((await now()) === "true,60,uno,true", `cat: and on again (${await now()})`);
    await ctx.close();
  }
});
