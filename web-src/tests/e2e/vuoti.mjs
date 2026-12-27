import { check, open, reactionOf, section, settle, url } from "./harness.mjs";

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
      const n = await page.evaluate(() => window.kuedroTest.hintCount());
      await page.tap("#hint");
      await page.waitForFunction((k) => window.kuedroTest.hintCount() > k, n, { timeout: 15000 });
      const told = await page.textContent("#toast"); // U lies in the only place left for it
      check(told.includes("Pezzo U: è già in un posto giusto. Non ci sono altri posti"), `hint: for the piece selected, already right (${told})`);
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
