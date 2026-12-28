import { check, devices, open, section, settle } from "./harness.mjs";

section("assi", "«SketchUp»: il pezzo segue il mouse lungo un asse, ogni clic cambia direzione; col dito", async () => {
  let ctx, page;
  const name = "T";
  const T = (fn, ...a) => page.evaluate(([f, a]) => window.kuedroTest[f](...a), [fn, a]);
  const pos = async () => (await T("piece", name)).pos;
  const held = () => page.evaluate(() => !document.querySelector("#controls").classList.contains("hidden"));
  const line = () => page.waitForFunction(() => { const a = window.kuedroTest.axis(); return a?.says && a; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => null);
  /** The axes on which two places differ. */
  const moved = (a, b) => a.flatMap((v, i) => (v !== b[i] ? [i] : [])).join();
  const axisNo = (a) => a.axis.findIndex(Boolean);
  const nextFrame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, "?goal=Cube4x4x4"));
  if (await page.isVisible("#goalClose")) await page.click("#goalClose");
  await page.click("#settingsBtn");
  await page.click("#ctlSketchup");
  await page.keyboard.press("Escape");
  check((await T("controls")) === "sketchup", "axes: chosen in the settings");
  await T("inFigure", name);
  await settle(page);
  // taken by a click: the first axis is the one across the screen
  let at = await T("screen", name);
  await page.mouse.move(at.x, at.y);
  await page.mouse.click(at.x, at.y);
  await settle(page);
  check(await page.isVisible(".for-axes.with-mouse >> nth=0") && !(await page.isVisible(".for-gestures >> nth=0")), "axes: the help is the one of this way of moving");
  const seen = [], start = await pos();
  let mouse = at;
  const walk = async (dx, dy) => { mouse = { x: mouse.x + dx, y: mouse.y + dy }; await page.mouse.move(mouse.x, mouse.y, { steps: 10 }); };
  for (let k = 0; k < 3; k++) {
    const a = await line(), from = await pos();
    seen.push(a);
    const px = a.len * 1.9;
    await walk(a.x * px, a.y * px);
    const to = await pos();
    check(moved(from, to) === String(axisNo(a)), `axes: with no button held the piece follows the mouse along «${a.says}» only: ${from} -> ${to}`);
    if (k === 0) {
      // across the line nothing moves; back along it the piece comes back
      await walk(-a.y * 60, a.x * 60);
      const across = await pos();
      await walk(-a.x * px, -a.y * px);
      check(moved(to, across) === "" && moved(from, await pos()) === "", `axes: across the line it stays, back along it comes back (${across}, ${await pos()})`);
      await walk(a.x * px, a.y * px);
    }
    await page.mouse.click(mouse.x, mouse.y);
    await nextFrame();
  }
  check(new Set(seen.map(axisNo)).size === 3 && seen[0].says === "destra e sinistra" && seen[2].says === "su e giù", `axes: each click passes to the next one (${seen.map((a) => a.says).join(", ")})`);
  check((await line()).says === seen[0].says && await held(), "axes: after the third the first again, the piece still in hand");
  // two quick clicks are two axes on
  await page.mouse.dblclick(mouse.x, mouse.y);
  await nextFrame();
  check((await line())?.says === seen[2].says && await held(), "axes: a double click is two clicks");
  // the way between two clicks is one move
  await page.keyboard.press("Control+z");
  const undone = await pos();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  check(moved(undone, start) !== "" && moved(await pos(), start) === "", `axes: one ↶ for the way between two clicks, three for all (${await pos()})`);
  // turning the view keeps it in hand and on its axis; the ring still turns it, by the keys too
  const says = (await line()).says;
  await page.mouse.move(150, 300);
  await page.mouse.down();
  await page.mouse.move(210, 300, { steps: 4 });
  await page.mouse.up();
  check((await line())?.says !== undefined && await held() && says === seen[2].says, "axes: turning the view keeps the piece in hand");
  const rot = (await T("piece", name)).rot;
  await page.keyboard.press("e");
  check((await T("piece", name)).rot !== rot, "axes: the keys still turn it");
  // however far the mouse goes, the piece is not thrown away; the right button lets it go
  await page.mouse.move(400, 560);
  await page.mouse.move(400, 90, { steps: 20 });
  check((await T("outBy", name)) === 3 && await held(), `axes: never too far from the box (${await T("outBy", name)})`);
  await page.mouse.click(400, 300, { button: "right" });
  check(!(await held()), "axes: a click of the right button lets it go");
  const left = await pos();
  await page.mouse.move(600, 420, { steps: 8 });
  check(moved(left, await pos()) === "" && (await T("axis")) === null, "axes: let go, it no longer follows");
  await ctx.close();

  // on a phone: a drag moves along the line, a tap changes it
  ({ ctx, page } = await open({ ...devices["Pixel 7"] }, "?goal=Cube4x4x4&controls=sketchup"));
  if (await page.isVisible("#goalClose")) await page.tap("#goalClose");
  await T("inFigure", name);
  await settle(page);
  at = await T("screen", name);
  await page.touchscreen.tap(at.x, at.y);
  await settle(page);
  const one = await line(), cdp = await ctx.newCDPSession(page);
  at = await T("screen", name);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const p0 = await pos();
  await touch("touchStart", at.x, at.y);
  for (let k = 1; k <= 8; k++) await touch("touchMove", at.x + (one.x * Math.max(one.len, 22) * 1.9 * k) / 8, at.y + (one.y * Math.max(one.len, 22) * 1.9 * k) / 8);
  await touch("touchEnd");
  check(moved(p0, await pos()) === String(axisNo(one)), `axes, phone: a drag moves it along «${one.says}»: ${p0} -> ${await pos()}`);
  await settle(page);
  at = await T("screen", name);
  await page.touchscreen.tap(at.x, at.y);
  await nextFrame();
  const two = await line();
  check(two && axisNo(two) !== axisNo(one) && await held(), `axes, phone: a tap passes to the next direction (${two?.says})`);
  await page.tap("#done");
  check(!(await held()), "axes, phone: «Fatto» lets it go");
  await ctx.close();
});
