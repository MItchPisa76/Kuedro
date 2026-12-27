import { check, open, section, settle, url } from "./harness.mjs";

section("gatto-resta", "Il gatto resta nei paraggi, non tocca i pezzi fissi, le sue opzioni nei profili", async () => {
  // it stays near the figure: washes or rests, and left alone it pushes the pieces away and puts them in the tray, one at a time
  {
    const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } }, "?goal=Cube4x4x4&shadows=0&catMode=zampata");
    const cat = () => page.evaluate(() => window.kuedroTest.cat());
    const board = () => page.evaluate(() => window.kuedroTest.onBoard());
    const count = (s) => s.split("|").length;
    const until = (what, arg) => page.waitForFunction(what, arg, { timeout: 45000, polling: "raf" }).then(() => true, () => false);
    await page.evaluate(() => window.kuedroTest.layStored(["T", "X", "Y"]));
    await settle(page);
    const before = await board();
    await page.evaluate(() => window.kuedroTest.waited(1000));
    await until(() => window.kuedroTest.cat().hit > 0);
    await page.mouse.click(30, 400); // the player is there: it only washes or rests
    const thrown = await board();
    check(await until(() => window.kuedroTest.cat().resting) && (await board()) === thrown, "cat: it stays near the figure and washes or rests");
    const at = (await cat()).at;
    check(at.x > 0 && at.x < 1000 && at.y > 0 && at.y < 760, `cat: in sight (${Math.round(at.x)}, ${Math.round(at.y)})`);
    await page.evaluate(() => window.kuedroTest.waited(20));
    check(await until((b) => window.kuedroTest.onBoard() !== b, thrown), "cat: left alone, it pushes a piece");
    const pushed = await board(), was = thrown.split("|"), now = pushed.split("|");
    check(was.filter((p) => !now.includes(p)).length === 1, "cat: one piece at a time");
    await page.evaluate(() => { Math.random = () => 0.99; }); // whether it takes the piece away is by chance: now it does (VISITOR.take)
    check(await until((n) => window.kuedroTest.onBoard().split("|").length < n, count(thrown)), "cat: then it puts a piece back in the tray");
    await page.evaluate(() => window.kuedroTest.sendAway());
    check((await board()) === before && (await until(() => !window.kuedroTest.cat().here)), "cat: sent away, every piece is back, the ones in the tray too");
    await ctx.close();
  }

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
