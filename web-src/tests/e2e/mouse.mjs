import { check, open, section, settle } from "./harness.mjs";

section("mouse", "Desktop: gesti col mouse (trascina carta, sposta, gira, Shift, zone, quarti di giro)", async () => {
  let ctx, page;
  // Desktop with a mouse: "Gesti" by default; a card dragged to the table, the piece dragged and turned.
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  check((await page.evaluate(() => window.kuedroTest.controls())) === "gesti", "desktop: with a mouse the controls are gestures");
  await page.click("#goalClose");
  check(!(await page.isVisible(".pads")), "desktop: no move and turn buttons in gesture mode");
  const card = (await page.$$("#tray .card"))[1];
  const name = "T";
  const box = await card.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 80, { steps: 4 });
  await page.mouse.move(640, 380, { steps: 8 });
  await page.mouse.up();
  check((await page.evaluate((n) => window.kuedroTest.piece(n), name)).onBoard, "desktop: a card dragged to the table puts its piece there");
  // the gestures below are tried on the piece in the figure, in the middle of the screen (laid round the
  // figure it may be under the piece's controls at the bottom)
  await page.evaluate((n) => window.kuedroTest.inFigure(n), name);
  const a = await page.evaluate((n) => window.kuedroTest.piece(n), name);
  {
    // over the piece: the zones show, the middle (move) under the pointer; while dragging, the held point
    // the piece glides to its cell after the card drag: wait until it stands still on screen
    // (a fixed wait is too short on a busy machine)
    await settle(page);
    const m = await page.evaluate((n) => window.kuedroTest.screen(n), name);
    await page.mouse.move(m.x + 2, m.y + 2);
    const z = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.on && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
    check(z.on && z.active === "middle" && !z.held, "desktop: over the piece the move and turn zones show (middle under the pointer)"
      + (z.on && z.active === "middle" ? "" : ` [at ${JSON.stringify(m)}, zones ${JSON.stringify(z)}, piece ${JSON.stringify(await page.evaluate((n) => window.kuedroTest.piece(n), name))}, camera ${JSON.stringify(await page.evaluate(() => window.kuedroTest.cam()))}]`));
    await page.mouse.down();
    await page.mouse.move(m.x + 30, m.y + 2, { steps: 3 });
    const zd = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.on && z.held && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
    await page.mouse.up();
    check(zd.on && !!zd.held, "desktop: while dragging, the point held shows");
    await page.mouse.move(5, 300);
    const off = await page.waitForFunction(() => !window.kuedroTest.zones().on, null, { timeout: 5000 }).then(() => true, () => false);
    check(off, "desktop: away from the pieces the zones go away");
  }
  const ax = await page.evaluate(() => window.kuedroTest.viewAxes());
  const idx = (v) => v.findIndex((x) => x !== 0);
  await settle(page);
  const at = await page.evaluate((n) => window.kuedroTest.screen(n), name);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 160, at.y, { steps: 10 });
  await page.mouse.up();
  const b = await page.evaluate((n) => window.kuedroTest.piece(n), name);
  check(b.pos[idx(ax.right)] !== a.pos[idx(ax.right)] && b.pos[idx(ax.fwd)] === a.pos[idx(ax.fwd)] && b.pos[idx(ax.up)] === a.pos[idx(ax.up)],
    "desktop: a drag to the right moves the piece along the screen's right axis only: " + a.pos + " -> " + b.pos);
  // a circle drawn with the right button turns the piece around the view axis
  await settle(page);
  const at2 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
  const r = 90;
  await page.mouse.move(at2.x + r, at2.y);
  await page.mouse.down({ button: "right" });
  for (let k = 1; k <= 12; k++) await page.mouse.move(at2.x + r * Math.cos((k * Math.PI) / 12), at2.y + r * Math.sin((k * Math.PI) / 12));
  const ringShown = await page.isVisible(".turnring");
  await page.mouse.up({ button: "right" });
  const c = await page.evaluate((n) => window.kuedroTest.piece(n), name);
  check(ringShown && c.rot !== b.rot, "desktop: a circle with the right button turns the piece (with a ring around it)");
  check(!(await page.isVisible(".turnring")), "desktop: the ring goes away on release");
  // Shift + drag: along the view direction
  await settle(page);
  const at3 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
  await page.mouse.move(at3.x, at3.y);
  await page.keyboard.down("Shift");
  await page.mouse.down();
  await page.mouse.move(at3.x, at3.y - 140, { steps: 10 });
  await page.mouse.move(at3.x, at3.y + 140, { steps: 20 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  const d = await page.evaluate((n) => window.kuedroTest.piece(n), name);
  const same = (i) => d.pos[i] === c.pos[i];
  // middle or edge: a point on the piece near its edge, then drags from there turn it by exactly 90 degrees
  const edgePoint = () => page.evaluate((n) => {
    const t = window.kuedroTest, c = t.screen(n), z = t.zone(n, c.x, c.y);
    for (let r = z.r * 0.95; r > z.r * 0.5; r -= 4)
      for (let k = 0; k < 32; k++) {
        const x = c.x + r * Math.cos((k * Math.PI) / 16), y = c.y + r * Math.sin((k * Math.PI) / 16);
        if (t.at(x, y) === n && t.zone(n, x, y).edge) return { x, y, cx: c.x, cy: c.y };
      }
    return null;
  }, name);
  // the angle between two rotations, in quarter turns (from the trace of R1^T R2)
  const quarters = (r1, r2) => page.evaluate(([a, b]) => {
    const R = window.kuedroTest.rotations(), m1 = R[a], m2 = R[b];
    let tr = 0;
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) tr += m1[k * 3 + i] * m2[k * 3 + i];
    return Math.round((Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))) / (Math.PI / 2)) * 100) / 100;
  }, [r1, r2]);
  {
    // from several views the gestures on offer never run too close to each other
    let worst = 0, views = 0;
    for (let k = 0; k < 6; k++) {
      await page.evaluate((t) => window.kuedroTest.view(t), k);
      await settle(page);
      const ep = await edgePoint();
      if (!ep) continue;
      views++;
      const o = await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y), [name, ep.x, ep.y]);
      for (const list of [o.moves, o.turns])
        for (let i = 0; i < list.length; i++)
          for (let j = i + 1; j < list.length; j++) worst = Math.max(worst, Math.abs(list[i].x * list[j].x + list[i].y * list[j].y));
    }
    await page.evaluate(() => window.kuedroTest.view(-1));
    await settle(page);
    check(views >= 4 && worst <= Math.cos((25 * Math.PI) / 180) + 1e-9, `desktop: from ${views} views no two gestures closer than 25 degrees`);
  }
  for (const [what, pick] of [["along the longest path shown", 0], ["along another path shown", 1]]) {
    await settle(page); // the piece glides to its cell: let it settle before aiming at its edge
    const before = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    const ep = await edgePoint();
    if (!ep) { check(false, "desktop: found a point on the edge of the piece"); break; }
    const offered = await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).turns, [name, ep.x, ep.y]);
    const o = offered[Math.min(pick, offered.length - 1)];
    const [ux, uy] = [o.x, o.y];
    await page.mouse.move(ep.x, ep.y);
    await page.mouse.down();
    // the zones are drawn with the next frame: wait for it
    const zEdge = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.active === "edge" && z.held && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
    check(zEdge.active === "edge" && !!zEdge.held, "desktop: taken by the edge, the turn zone lights up and the point held shows");
    const shown = await page.evaluate(() => window.kuedroTest.guide());
    check(shown.length >= 2 && shown.every((c) => c.startsWith("turn")), `desktop: grabbing the edge shows the turns on offer (${shown.length / 2} axes)`);
    await page.mouse.move(ep.x + ux * 130, ep.y + uy * 130, { steps: 12 });
    await page.waitForTimeout(120); // stopped before letting go: no flick
    await page.mouse.up();
    check((await page.evaluate(() => window.kuedroTest.guide())).length === 0, "desktop: the turn paths go away on release");
    const after = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    const q = await quarters(before.rot, after.rot);
    check(q === 1 && JSON.stringify(after.pos) === JSON.stringify(before.pos),
      `desktop: a drag from the edge ${what} turns the piece by exactly 90 degrees and does not move it (${q} quarter turns)`);
  }
  {
    // a quarter turn, on and on for a second one in the same press, then back the same way turns it back (same axis)
    await settle(page);
    const before = await page.evaluate((n) => window.kuedroTest.piece(n), name);
    const ep = await edgePoint();
    // round an axis across the view: straight on, the piece goes on turning (round the view's own it turns like a wheel)
    const o = ep && (await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).turns, [name, ep.x, ep.y])).find((t) => !t.axis[idx(ax.fwd)]);
    if (!o) check(false, "desktop: found a point on the edge of the piece");
    else {
      await page.mouse.move(ep.x, ep.y);
      await page.mouse.down();
      await page.mouse.move(ep.x + o.x * 130, ep.y + o.y * 130, { steps: 6 });
      const mid = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      const shown = await page.evaluate(() => window.kuedroTest.guide());
      const ways = new Set([before.rot, mid.rot]);
      for (let k = 150; k <= 390; k += 20) {
        await page.mouse.move(ep.x + o.x * k, ep.y + o.y * k);
        ways.add((await page.evaluate((n) => window.kuedroTest.piece(n), name)).rot);
      }
      check(ways.size >= 3, `desktop: going on, the piece turns on past the quarter turn (${ways.size} orientations)`);
      await page.mouse.move(ep.x - o.x * 10, ep.y - o.y * 10, { steps: 12 });
      await page.mouse.up();
      const after = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      check((await quarters(before.rot, mid.rot)) === 1 && shown.length === 2,
        `desktop: after a turn only that turn stays on offer (${shown.length / 2} axis shown)`);
      check((await quarters(before.rot, after.rot)) === 0 && JSON.stringify(after.pos) === JSON.stringify(before.pos),
        "desktop: in the same press, dragging back turns the piece back");
    }
    {
      // the piece follows the pointer: a short drag tilts it, let go it comes back; so does a short move
      await settle(page);
      const before = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      const ep = await edgePoint();
      const o = (await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).turns, [name, ep.x, ep.y]))[0];
      const lag = (what, min) => page.waitForFunction(([n, what, min]) => { const l = window.kuedroTest.lag(n); return l[what] > min && l; }, [name, what, min], { timeout: 5000 }).then((h) => h.jsonValue(), () => null);
      await page.mouse.move(ep.x, ep.y);
      await page.mouse.down();
      await page.mouse.move(ep.x + o.x * 30, ep.y + o.y * 30, { steps: 4 });
      const tilt = await lag("angle", 10);
      await page.waitForTimeout(120); // stopped before letting go: a quick flick would turn it
      await page.mouse.up();
      await settle(page);
      const after = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      check(!!tilt && tilt.angle < 35 && after.rot === before.rot && (await page.evaluate((n) => window.kuedroTest.lag(n).angle, name)) < 0.5,
        `desktop: a short drag tilts the piece with the pointer, let go it comes back (${tilt?.angle.toFixed(0)} degrees)`);
      const c = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      const m = (await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).moves, [name, c.x, c.y]))[0];
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.move(c.x + m.x * m.len * 0.4, c.y + m.y * m.len * 0.4, { steps: 4 });
      const slid = await lag("dist", 0.3);
      await page.mouse.up();
      await settle(page);
      const end = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      check(!!slid && JSON.stringify(end.pos) === JSON.stringify(before.pos), `desktop: a short move slides the piece with the pointer, let go it comes back (${slid?.dist.toFixed(2)} cells)`);
    }
    // a move: the piece stays under the pointer, also when the drag bends; back where it was taken it is back in its
    // place. With oneAxis it goes along the first axis only
    for (const oneAxis of [false, true]) {
      if (oneAxis) await page.evaluate(() => document.querySelector("#setOneAxis").click());
      await settle(page);
      const spot = () => page.evaluate((n) => ({ pos: window.kuedroTest.piece(n).pos, at: window.kuedroTest.screen(n) }), name);
      const s0 = await spot(), from = s0.at;
      const mv = await page.evaluate(([n, x, y]) => window.kuedroTest.options(n, x, y).moves, [name, from.x, from.y]);
      const to = (k0, k1) => ({ x: from.x + mv[0].x * mv[0].len * k0 + mv[1].x * mv[1].len * k1, y: from.y + mv[0].y * mv[0].len * k0 + mv[1].y * mv[1].len * k1 });
      const go = async (a, b) => { const p = to(a, b); await page.mouse.move(p.x, p.y, { steps: 10 }); await settle(page); return { ...(await spot()), p }; };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      const s1 = await go(2, 0), s2 = await go(2, 2), s3 = await go(0, 0);
      await page.mouse.up();
      const axes = (a, b) => a.pos.filter((v, i) => v !== b.pos[i]).length, off = Math.hypot(s2.at.x - s2.p.x, s2.at.y - s2.p.y);
      if (oneAxis) check(axes(s1, s0) === 1 && axes(s2, s0) <= 1, `desktop: with oneAxis a drag moves the piece along one axis only (${s0.pos} -> ${s1.pos} -> ${s2.pos})`);
      else check(axes(s1, s0) === 1 && axes(s2, s0) === 2 && off < 25, `desktop: a drag that bends takes the piece along, under the pointer (${s0.pos} -> ${s1.pos} -> ${s2.pos}, ${off.toFixed(0)} px away)`);
      check(axes(s3, s0) === 0, `desktop: in the same press, dragging back moves it back (${s3.pos})`);
    }
    await page.evaluate(() => document.querySelector("#setOneAxis").click());
  }
  check(!same(idx(ax.fwd)) && same(idx(ax.right)) && same(idx(ax.up)), "desktop: Shift + drag moves the piece in depth only: " + c.pos + " -> " + d.pos);
  {
    // the piece stays active while the cursor is inside its rotation circle, also off the piece itself
    await settle(page);
    const offPoint = () => page.evaluate((n) => {
      const t = window.kuedroTest, c = t.screen(n), z = t.zone(n, c.x, c.y);
      for (let r = z.r * 0.9; r > z.r * 0.5; r -= 3)
        for (let k = 0; k < 48; k++) {
          const x = c.x + r * Math.cos((k * Math.PI) / 24), y = c.y + r * Math.sin((k * Math.PI) / 24);
          if (t.at(x, y) === null) return { x, y };
        }
      return null;
    }, name);
    const off = await offPoint();
    if (!off) check(false, "desktop: found a point inside the circle but off the piece");
    else {
      const s1 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      await page.mouse.move(s1.x, s1.y);
      await page.mouse.move(off.x, off.y, { steps: 6 });
      const zo = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.on && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
      check(zo.on && zo.active === "edge", "desktop: off the piece but inside its circle the zones stay, on the turn ring");
      const held = () => page.evaluate(() => !document.querySelector("#controls").classList.contains("hidden"));
      await page.mouse.down();
      await page.mouse.move(off.x + 12, off.y + 12, { steps: 3 });
      const zh = await page.waitForFunction(() => { const z = window.kuedroTest.zones(); return z.held && z; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => ({}));
      await page.mouse.up();
      check(!!zh.held && await held(), "desktop: pressed inside the circle off the piece, the piece is taken (not the view)");
      // a click there, or far from the pieces, lets the piece go; turning the view does not
      await settle(page);
      const off2 = await offPoint();
      await page.mouse.click(off2.x, off2.y);
      check(!(await held()), "desktop: a click off the piece, inside its circle, lets it go");
      await settle(page);
      const s2 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      await page.mouse.click(s2.x, s2.y);
      check(await held(), "desktop: a click on the piece takes it again");
      const far = { x: 200, y: 300 };
      await page.mouse.move(far.x, far.y);
      await page.mouse.down();
      await page.mouse.move(far.x + 60, far.y, { steps: 4 });
      await page.mouse.up();
      check(await held(), "desktop: turning the view keeps the piece selected");
      await page.mouse.click(far.x, far.y);
      check(!(await held()), "desktop: a click on the background lets the piece go");
      // with a piece selected no other one shows its zones or is taken, until it is let go
      await page.evaluate((n) => { for (const q of ["O", "X"]) window.kuedroTest.inFigure(q); }, name);
      await settle(page);
      const s3 = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      await page.mouse.click(s3.x, s3.y);
      await settle(page);
      const title = () => page.textContent("#pieceName");
      const mine = await title();
      const otherSpot = () => page.evaluate((n) => {
        // on another piece, out of the selected one's circle
        const t = window.kuedroTest, c = t.screen(n), z = t.zone(n, c.x, c.y);
        for (let x = 200; x < 1100; x += 6) for (let y = 120; y < 600; y += 6) {
          const a = t.at(x, y);
          if (a && a !== n && Math.hypot(x - c.x, y - c.y) > z.r + 4) return { x, y };
        }
        return null;
      }, name);
      const spot = await otherSpot();
      if (!spot) check(false, "desktop: found another piece out of the selected one's circle");
      else {
        await page.mouse.move(spot.x, spot.y);
        await settle(page);
        check(!(await page.evaluate(() => window.kuedroTest.zones().on)), "desktop: with a piece selected no zones on another one");
        await page.mouse.click(spot.x, spot.y);
        await settle(page);
        check((await title()) === mine && !(await page.evaluate(() => window.kuedroTest.zones().on)), "desktop: a click on another piece does not take it, nor show its zones");
        await page.keyboard.press("Escape");
        await settle(page);
        const again = await otherSpot(); // the view moved: the piece's controls went away
        await page.mouse.move(again.x, again.y);
        const shows = await page.waitForFunction(() => window.kuedroTest.zones().on, null, { timeout: 5000 }).then(() => true, () => false);
        check(shows, "desktop: the first let go, the other piece shows its zones");
      }
    }
  }
  {
    // the circle has one size: any piece, any zoom
    const radii = [];
    for (const n of ["O", "L"]) {
      await page.evaluate((n) => window.kuedroTest.inFigure(n), n);
      await settle(page);
      radii.push(await page.evaluate((n) => window.kuedroTest.zone(n, 0, 0).r, n));
    }
    await page.click("#zoomOut");
    await settle(page);
    radii.push(await page.evaluate(() => window.kuedroTest.zone("L", 0, 0).r));
    check(new Set(radii).size === 1 && radii[0] >= 84, `desktop: the move and turn zones keep one size for every piece and zoom (${radii})`);
  }
  await ctx.close();
  {
    // a piece on top of another: the shared cells show; let go, it moves to a free place
    ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
    await page.click("#goalClose");
    await page.evaluate(() => window.kuedroTest.inFigure("O"));
    await page.click("#tray .card >> nth=0");
    await page.evaluate(() => { const t = window.kuedroTest, o = t.piece("O"); t.put("X", o.pos, t.piece("X").rot); });
    const on = await page.evaluate(() => window.kuedroTest.overlaps());
    const chip = await page.textContent("#pieceStatus");
    check(on.shown && on.cells > 0 && chip === "sopra O", `overlap: the shared cells show and the status names the piece below (${on.cells}, ${chip})`);
    await page.keyboard.press("Escape");
    const off = await page.evaluate(() => ({ ...window.kuedroTest.overlaps(), onBoard: window.kuedroTest.piece("X").onBoard }));
    check(!off.shown && off.cells === 0 && off.onBoard, "overlap: let go, the piece goes to a free place on the board");
    await ctx.close();
  }
  // «Salta le rotazioni inutili»: on a flat figure a piece never stands up; switched off, every quarter turn
  for (const [query, flat] of [["?goal=Square8x8", true], ["?goal=Square8x8&skipTurns=0", false]]) {
    ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, query));
    if (await page.isVisible("#goalClose")) await page.click("#goalClose");
    await page.click("#tray .card >> nth=9");
    const n = await page.evaluate(() => { window.kuedroTest.inFigure("L"); return "L"; });
    await settle(page);
    const at = await page.evaluate((n) => window.kuedroTest.screen(n), n);
    await page.mouse.click(at.x, at.y);
    const rows = () => page.evaluate((n) => { const { rot } = window.kuedroTest.piece(n); return { rot, up: window.kuedroTest.rotations()[rot].slice(3, 6).join() }; }, n);
    const before = await rows();
    await page.keyboard.press("r");
    const after = await rows();
    // lying down again: the same axis is up, the other way round
    const turnedOver = after.up === before.up.split(",").map((v) => String(-v)).join();
    check(after.rot !== before.rot && turnedOver === flat, `desktop: on a flat figure a tilt ${flat ? "turns the piece over" : "stands the piece up with skipTurns=0"} (${before.up} -> ${after.up})`);
    await ctx.close();
  }
});
