import { check, open, section, settle } from "./harness.mjs";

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
