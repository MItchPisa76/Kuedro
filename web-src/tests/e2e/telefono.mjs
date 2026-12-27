import { check, devices, hint, open, section, solveWithHints } from "./harness.mjs";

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
  ({ ctx, page } = await open({ ...devices["Pixel 7"] }, "?controls=bottoni&hintLocal=14"));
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
