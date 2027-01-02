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
  // the click after the last axis stops it: it stays where it is, still in hand, and shows its zones
  const mode = () => T("axisMode"), stop = await pos();
  await page.mouse.move(mouse.x + 90, mouse.y + 90, { steps: 6 });
  check((await mode()) === "still" && moved(stop, await pos()) === "" && await held() && (await T("axis")) === null, "axes: after the third a click takes the movement away, the piece stays in hand");
  check(await page.waitForFunction(() => window.kuedroTest.zones().on, null, { timeout: 5000 }).then(() => true, () => false), "axes: still, it shows where to click to move and to turn");
  await settle(page);
  at = await T("screen", name);
  // in the middle: it moves again, from the first; two quick clicks are two axes on
  await page.mouse.click(at.x, at.y);
  check((await line())?.says === seen[0].says, "axes: still, a click in the middle moves it again");
  mouse = at;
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
  // the turns, in the same way: the ring of the still piece, one axis at a time, and a click to stop
  await page.mouse.click(210, 300);
  check((await mode()) === "still", "axes: a click anywhere passes on");
  await settle(page);
  at = await T("screen", name);
  const ringAt = { x: at.x + (await T("zone", name, at.x, at.y)).r * 0.75, y: at.y };
  await page.mouse.click(ringAt.x, ringAt.y);
  check((await mode()) === "turn", "axes: still, a click on the ring turns it");
  const R = await T("rotations"), turns = [];
  const p1 = await pos();
  mouse = ringAt;
  for (let k = 0; k < 4 && (await mode()) === "turn"; k++) {
    const a = await line(), from = (await T("piece", name)).rot;
    await walk(k % 2 ? -90 : 90, 0);
    await walk(0, 90); // one of the two ways goes along with it
    const to = (await T("piece", name)).rot;
    // the axis of the turn is the row its matrix leaves alone
    const row = (r, i) => R[r].slice(i * 3, i * 3 + 3).join();
    turns.push({ says: a.says, ok: from !== to && row(from, axisNo(a)) === row(to, axisNo(a)) });
    await page.mouse.click(mouse.x, mouse.y);
    await walk(0, -90);
    if ((await mode()) === "still") break;
    await page.keyboard.press("Control+z"); // what the way back did
  }
  check(turns.length === 3 && turns.every((t) => t.ok) && moved(p1, await pos()) === "", `axes: with no button held it turns round one axis at a time (${turns.map((t) => `${t.says} ${t.ok}`).join(", ")})`);
  const r0 = (await T("piece", name)).rot;
  await walk(-80, 60);
  check((await mode()) === "still" && (await T("piece", name)).rot === r0, "axes: after the last a click takes the rotation away");
  // the space bar goes from moving to turning
  await page.keyboard.press("Space");
  const first = await mode();
  await page.keyboard.press("Space");
  check(first === "move" && (await mode()) === "turn", `axes: the space bar passes from turning to moving and back (${first})`);
  await page.keyboard.press("Space");
  await nextFrame();
  await page.mouse.click(210, 300);
  await page.mouse.click(210, 300); // up and down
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

  // always three axes and then still, each with its turn, also where a turn is of no use: a symmetric piece, a flat figure
  for (const [goal, piece] of [["Cube4x4x4", "X"], ["Cube4x4x4", "O"], ["Square8x8", "X"]]) {
    ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, `?goal=${goal}&controls=sketchup`));
    if (await page.isVisible("#goalClose")) await page.click("#goalClose");
    await T("inFigure", piece);
    await settle(page);
    const c = await T("screen", piece);
    await page.mouse.click(c.x, c.y);
    await page.keyboard.press("Space");
    const says = [];
    let turned = 0;
    for (let k = 0; k < 5 && (await T("axisMode")) === "turn"; k++) {
      says.push((await line())?.says);
      const from = (await T("piece", piece)).rot;
      await page.mouse.move(c.x + 90, c.y, { steps: 8 });
      await page.mouse.move(c.x + 90, c.y + 90, { steps: 8 });
      await page.mouse.click(c.x + 90, c.y + 90); // half a turn is made by then, or when let go over a third of the way
      if ((await T("piece", piece)).rot !== from) turned++;
      await page.mouse.move(c.x, c.y);
      await nextFrame();
    }
    check(says.join() === "volta,inclina,gira" && turned === 3 && (await T("axisMode")) === "still", `axes: ${piece} in ${goal}, three turns and then still (${says}, ${turned} turned)`);
    await ctx.close();
  }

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
  // still, the ring: a drag then turns it
  await page.touchscreen.tap(at.x, at.y);
  await page.touchscreen.tap(at.x, at.y);
  await settle(page);
  at = await T("screen", name);
  await page.touchscreen.tap(at.x + (await T("zone", name, at.x, at.y)).r * 0.75, at.y);
  const mt = await T("axisMode"), before = (await T("piece", name)).rot;
  await touch("touchStart", at.x, at.y);
  for (let k = 1; k <= 8; k++) await touch("touchMove", at.x + 11 * k, at.y);
  await touch("touchEnd");
  check(mt === "turn" && (await T("piece", name)).rot !== before, `axes, phone: still, a tap on the ring, then a drag turns it (${mt})`);
  // right after a drag (within a few ms, no finger is that quick) the browser takes a tap as the end of the drag's
  // fling, and gives no click
  await settle(page);
  await page.waitForTimeout(150);
  await page.tap("#done");
  check(!(await held()), "axes, phone: «Fatto» lets it go");
  await ctx.close();
});
