import { check, devices, open, section, settle } from "./harness.mjs";

section("stick", "i due stick: ⚙, uno sposta e uno ruota il pezzo scelto, anche insieme, ↶; telefono dritto e girato", async () => {
  let ctx, page;
  const name = "T";
  const T = (fn, ...a) => page.evaluate(([f, a]) => window.kuedroTest[f](...a), [fn, a]);
  const piece = () => T("piece", name);
  const moved = (a, b) => a.flatMap((v, i) => (v !== b[i] ? [i] : [])).join();
  const middle = async (kind) => { const r = await page.locator(".stick--" + kind).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, reach: r.width * 0.32 }; };

  // ---- no touch screen: no sticks, even if asked for, and nothing in ⚙; the admin version has them, for the profiles
  ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 } }, "?goal=Cube4x4x4&sticks=1&controls=bottoni"));
  if (await page.isVisible("#goalClose")) await page.click("#goalClose");
  await T("inFigure", name);
  await settle(page);
  const c0 = await T("screen", name);
  await page.mouse.click(c0.x, c0.y);
  await settle(page);
  check(await page.isVisible(".pads") && !(await page.isVisible("#sticks")) && !(await page.$("#plugin-stick")) && !!(await page.$("#plugin-gatto")), "stick: without a touch screen they are not there, nor in ⚙");
  await page.goto(page.url().replace("?", "?admin=1&"));
  await page.waitForFunction(() => window.kuedroTest);
  check(!!(await page.$("#plugin-stick")), "stick: the admin version has them in ⚙ anyway");
  await ctx.close();

  // ---- a computer with a touch screen, with the mouse
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 }, hasTouch: true }, "?goal=Cube4x4x4"));
  if (await page.isVisible("#goalClose")) await page.click("#goalClose");
  await T("inFigure", name);
  await settle(page);
  let at = await T("screen", name);
  await page.mouse.click(at.x, at.y);
  check(await page.isVisible("#controls") && !(await page.isVisible("#sticks")), "stick: off until enabled");
  await page.click("#settingsBtn");
  await page.click("#setSticks");
  await page.keyboard.press("Escape");
  await settle(page);
  check(await page.isVisible("#sticks"), "stick: enabled in ⚙, they show with a piece in hand");
  const push = async (kind, dx, dy, ms = 0) => {
    const m = await middle(kind), l = Math.hypot(dx, dy);
    await page.mouse.move(m.x, m.y);
    await page.mouse.down();
    await page.mouse.move(m.x + (dx / l) * m.reach, m.y + (dy / l) * m.reach, { steps: 3 });
    if (ms) await page.waitForTimeout(ms);
    await page.mouse.up();
  };
  // each way the view offers, one cell at a time, the way the piece goes on the screen
  at = await T("screen", name);
  const { moves, turns } = await T("options", name, at.x, at.y);
  check(moves.length === 3 && turns.length === 3, `stick: three ways to move and three to turn from here (${moves.length}, ${turns.length})`);
  for (const o of moves) for (const sign of [1, -1]) {
    const from = (await piece()).pos;
    await push("move", o.x * sign, o.y * sign);
    const to = (await piece()).pos, axis = o.axis.findIndex(Boolean);
    check(moved(from, to) === String(axis) && (to[axis] - from[axis]) * sign >= 1, `stick: pushed along ${o.axis} (${sign}) it goes that way: ${from} -> ${to}`);
  }
  const R = await T("rotations"), row = (r, i) => R[r].slice(i * 3, i * 3 + 3).join();
  for (const o of turns) {
    const from = await piece();
    await push("turn", o.x, o.y);
    const to = await piece(), axis = o.axis.findIndex(Boolean);
    check(from.rot !== to.rot && row(from.rot, axis) === row(to.rot, axis) && moved(from.pos, to.pos) === "", `stick: the other turns it round ${o.axis} (${from.rot} -> ${to.rot})`);
    await settle(page);
  }
  // held it goes on, never so far that it goes back to the tray; all of it is one move for ↶
  const before = await piece();
  await push("move", moves[0].x, moves[0].y, 2500);
  const out = await piece();
  check(out.onBoard && (await T("outBy", name)) === 3 && await page.isVisible("#sticks"), `stick: held it goes on, but not away from the board (${before.pos} -> ${out.pos})`);
  await page.click("#undo");
  check(moved((await piece()).pos, before.pos) === "", "stick: one ↶ for the whole push");
  await page.click("#done");
  check(!(await page.isVisible("#sticks")), "stick: with the piece let go they are gone");
  await ctx.close();

  // ---- phones: two thumbs at once; nothing covered; the sides swapped
  const phone = { ...devices["Pixel 7"] }, size = phone.viewport;
  for (const [how, viewport] of [["straight", size], ["on its side", { width: 863, height: 360 }]]) {
    ({ ctx, page } = await open({ ...phone, viewport, screen: viewport }, "?goal=Cube4x4x4&sticks=1"));
    if (await page.isVisible("#goalClose")) await page.tap("#goalClose");
    await T("inFigure", name);
    await settle(page);
    at = await T("screen", name);
    await page.touchscreen.tap(at.x, at.y);
    await settle(page);
    const boxes = await page.evaluate(() => Object.fromEntries([".stick--move", ".stick--turn", "#tray", "#controls", ".topbar", "#zoomIn", "#zoomOut", "#viewReset"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, [r.left, r.top, r.right, r.bottom]]; })));
    const cross = (a, b) => a[2] > a[0] && b[2] > b[0] && a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
    const hits = Object.keys(boxes).flatMap((a, i, all) => all.slice(i + 1).filter((b) => (a + b).includes("stick") && cross(boxes[a], boxes[b])).map((b) => a + " " + b));
    check(!hits.length && boxes[".stick--move"][0] >= 0 && boxes[".stick--turn"][2] <= viewport.width, `stick, phone ${how}: over nothing else, inside the screen (${hits})`);
    const c = await T("cam");
    check(c.fa.bottom - c.fa.top >= 120 && c.fa.right - c.fa.left > 200, `stick, phone ${how}: room left for the figure (${Math.round(c.fa.right - c.fa.left)} x ${Math.round(c.fa.bottom - c.fa.top)})`);
    const o = await T("options", name, at.x, at.y), a = await middle("move"), b = await middle("turn");
    const from = await piece(), cdp = await ctx.newCDPSession(page);
    const points = (k) => [[a, o.moves[0], 1], [b, o.turns[0], 2]].map(([m, w, id]) => ({ x: m.x + w.x * m.reach * k, y: m.y + w.y * m.reach * k, id }));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(0).slice(0, 1) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(0) });
    for (const k of [0.3, 0.7, 1]) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(k) });
    const to = await piece();
    check(moved(from.pos, to.pos) !== "" && from.rot !== to.rot, `stick, phone ${how}: two thumbs move and turn it together (${from.pos} ${from.rot} -> ${to.pos} ${to.rot})`);
    // the first thumb goes, the other still turns it: the same move
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(1).slice(1) });
    const more = await page.waitForFunction(([n, r]) => window.kuedroTest.piece(n).rot !== r, [name, to.rot], { timeout: 5000 }).then(() => true, () => false);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    check(more, `stick, phone ${how}: one thumb up, the other goes on`);
    // a tap within a few ms of a drag is taken as the end of its fling, and gives no click
    await page.waitForTimeout(150);
    await page.tap("#undo");
    const back = await piece();
    check(moved(from.pos, back.pos) === "" && back.rot === from.rot, `stick, phone ${how}: one ↶ for both (${back.pos} ${back.rot})`);
    await ctx.close();
  }
  ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 }, hasTouch: true }, "?goal=Cube4x4x4&sticks=1&stickMove=right&stickSize=large&controls=bottoni"));
  if (await page.isVisible("#goalClose")) await page.click("#goalClose");
  await T("inFigure", name);
  await settle(page);
  at = await T("screen", name);
  const ready = await page.evaluate(() => ({ ...document.querySelector("#sticks").dataset }));
  check(ready.move === "right" && ready.size === "large", `stick: in their place before they show, not a frame later (${JSON.stringify(ready)})`);
  await page.mouse.click(at.x, at.y);
  check((await middle("move")).x > (await middle("turn")).x && !(await page.isVisible(".pads")), "stick: the one that moves on the right; they take the place of the buttons");
  await ctx.close();
});
