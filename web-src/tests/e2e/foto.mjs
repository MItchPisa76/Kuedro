import { check, goalsJson, open, section, solveWithHints, url } from "./harness.mjs";

section("foto", "Da una foto: schema piatto, angoli a mano, celle, Controlla, Risolto", async () => {
  let ctx, page;
  // A photo of a half-done real board: a picture is made in the page (a pale box, some cells red, a
  // little uneven, seen slightly in perspective), its corners marked, then the pieces laid out.
  const sol = goalsJson.find((g) => g.name === "Square8x8").solution;
  const want = ["X", "T", "U", "W", "V"].flatMap((n) => sol[n]).map((c) => c.join()).sort();
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.goto(url + "?advanced=1&goal=Square8x8");
  await page.waitForSelector("#tray .card", { state: "attached" });
  await page.click("#goalBtn");
  check(await page.isVisible("#photoBtn"), "photo: the figure panel offers «Da una foto»");
  const corners = [[150, 90], [690, 120], [720, 640], [110, 610]];
  const dataUrl = await page.evaluate(([cells, q]) => {
    const cv = document.createElement("canvas");
    cv.width = 820; cv.height = 720;
    const g = cv.getContext("2d");
    g.fillStyle = "#6d6a62"; g.fillRect(0, 0, 820, 720); // the table
    // bilinear map of the unit square on the four corners (near enough to a photo for the test)
    const P = (u, v) => [0, 1].map((i) => (1 - u) * (1 - v) * q[0][i] + u * (1 - v) * q[1][i] + u * v * q[2][i] + (1 - u) * v * q[3][i]);
    const quad = (u0, v0, u1, v1, col) => {
      g.beginPath(); g.moveTo(...P(u0, v0)); g.lineTo(...P(u1, v0)); g.lineTo(...P(u1, v1)); g.lineTo(...P(u0, v1)); g.closePath();
      g.fillStyle = col; g.fill();
    };
    quad(0, 0, 1, 1, "#e6d9bd"); // the box bottom
    const on = new Set(cells);
    let n = 0;
    for (let x = 0; x < 8; x++)
      for (let z = 0; z < 8; z++) {
        const shade = 0.85 + 0.15 * ((n++ * 37) % 10) / 10;
        if (on.has([x, 0, z].join())) quad(x / 8 + 0.004, z / 8 + 0.004, (x + 1) / 8 - 0.004, (z + 1) / 8 - 0.004, `rgb(${Math.round(205 * shade)},${Math.round(40 * shade)},${Math.round(45 * shade)})`);
        g.strokeStyle = "rgba(90,70,50,.5)"; g.beginPath(); g.moveTo(...P(x / 8, 0)); g.lineTo(...P(x / 8, 1)); g.stroke();
      }
    return cv.toDataURL("image/png");
  }, [want, corners]);
  await page.click("#photoBtn");
  check(await page.isVisible("#photoPanel"), "photo: the photo panel opens");
  await page.evaluate((u) => window.kuedroTest.photo.load(u), dataUrl);
  await page.evaluate((c) => window.kuedroTest.photo.corners(c), corners);
  const got = await page.evaluate(() => window.kuedroTest.photo.filled());
  check(JSON.stringify(got) === JSON.stringify(want), `photo: the cells with a piece are found (${got.length} of ${want.length})`);
  // a tap on a cell turns it off, another turns it back on
  const at = await page.evaluate((q) => {
    const r = document.getElementById("photoCanvas").getBoundingClientRect(), k = r.width / 820;
    const u = 6.5 / 8, v = 6.5 / 8; // an empty cell, away from the corner handles
    const x = (1 - u) * (1 - v) * q[0][0] + u * (1 - v) * q[1][0] + u * v * q[2][0] + (1 - u) * v * q[3][0];
    const y = (1 - u) * (1 - v) * q[0][1] + u * (1 - v) * q[1][1] + u * v * q[2][1] + (1 - u) * v * q[3][1];
    return { x: r.left + x * k, y: r.top + y * k };
  }, corners);
  await page.mouse.click(at.x, at.y);
  const plus = await page.evaluate(() => window.kuedroTest.photo.filled().length);
  await page.mouse.click(at.x, at.y);
  const back = await page.evaluate(() => window.kuedroTest.photo.filled().length);
  check(plus === want.length + 1 && back === want.length, `photo: a tap on a cell corrects it (${want.length} → ${plus} → ${back})`);
  await page.click("#photoBuild");
  await page.waitForFunction(() => ["yes", "no", "unknown", "cells"].includes(window.kuedroTest.photo.verdict()), null, { timeout: 30000 });
  const verdict = await page.evaluate(() => window.kuedroTest.photo.verdict());
  const placed = await page.evaluate(() => window.kuedroTest.photo.placed());
  check(verdict === "yes", "photo: «Controlla» finds a whole solution that keeps the pieces of the photo (" + verdict + ")");
  check(JSON.stringify(placed) === JSON.stringify(want) && (await page.isVisible("#photoPanel")),
    `photo: the pieces are laid on exactly the cells of the photo (${placed.length} cells), the answer in the panel`);
  await page.click("#goalBtn");
  check(await page.isHidden("#photoPanel") && await page.isEnabled("#goalPlay") && /Dalle foto: 5 pezzi/.test(await page.textContent("#goalImported")), "photo: recognised, «Gioca» of the figure menu is on");
  await page.click("#photoBtn");
  await page.click("#photoPlay");
  check(!(await page.isVisible("#photoPanel")) && !(await page.isVisible("#goalPanel")), "photo: «Gioca con questi pezzi» closes the menus and starts the game");
  check((await page.textContent("#progress")).trim().startsWith("5 "), "photo: 5 pieces on the board: " + (await page.textContent("#progress")).trim());
  await page.click("#goalBtn");
  await page.click("#photoBtn");
  await page.click("#photoSolve");
  check((await page.textContent("#progress")).trim().startsWith("13 "), "photo: «Mostra la soluzione» completes the figure: " + (await page.textContent("#progress")).trim());
  // the «Risolto!» box closes and the finished figure stays
  await page.waitForSelector("#solved:not(.hidden)");
  await page.click("#solvedClose");
  check(!(await page.isVisible("#solved")) && (await page.textContent("#progress")).trim().startsWith("13 "),
    "solved: «Chiudi» hides the box and keeps the solution on the board");
  // a cell alone: no piece covers it
  await page.evaluate(() => window.kuedroTest.restart());
  await page.click("#goalBtn");
  await page.click("#photoBtn");
  await page.evaluate(() => window.kuedroTest.photo.setFilled(["3,0,3"]));
  await page.click("#photoBuild");
  await page.waitForFunction(() => ["yes", "no", "unknown", "cells"].includes(window.kuedroTest.photo.verdict()), null, { timeout: 30000 });
  check((await page.evaluate(() => window.kuedroTest.photo.verdict())) === "cells", "photo: cells no piece can cover are told apart");
  check(await page.isDisabled("#photoPlay"), "photo: nothing recognised, «Gioca con questi pezzi» is off");
  await page.click("#photoChangeGoal");
  check(await page.isDisabled("#goalPlay"), "photo: and so is «Gioca» of the figure menu");
  await ctx.close();
});

section("foto-livelli", "Foto 3/4 di una figura su più livelli (3 foto)", async () => {
  let ctx, page;
  // A figure on more levels from photos at an angle: the scene itself, drawn from 3 corners with pieces of the
  // stored solution in, is the photo; then the board is emptied and the figure rebuilt from the 3 photos
  {
    const cubeSol = goalsJson.find((g) => g.name === "Cube4x4x4").solution;
    const real = ["X", "T", "U", "W"].flatMap((n2) => cubeSol[n2]).map((c) => c.join()).sort();
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 } }));
    await page.goto(url + "?advanced=1&goal=Cube4x4x4&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await page.evaluate((cells) => window.kuedroTest.photo.setFilled(cells), real);
    await page.evaluate(() => window.kuedroTest.photo.check());
    await page.waitForFunction(() => window.kuedroTest.photo.verdict() === "yes", null, { timeout: 60000 });
    const shots = [];
    for (const k of [0, 2, 4]) {
      await page.evaluate((k2) => window.kuedroTest.view(k2), k);
      await page.waitForTimeout(1500);
      shots.push(await page.evaluate(() => window.kuedroTest.snapshot()));
    }
    await page.evaluate(() => window.kuedroTest.restart());
    await page.click("#goalBtn");
    await page.click("#photoBtn");
    check(/tre quarti/.test(await page.textContent("#photoHelp")) && (await page.textContent("#photoPick")).includes("3/4"),
      "photo 3/4: a figure on more levels asks for photos at an angle");
    for (const [i, s2] of shots.entries()) {
      await page.evaluate((u) => window.kuedroTest.photo.addView(u), s2.url);
      await page.evaluate(([i2, c]) => window.kuedroTest.photo.viewCorners(i2, c), [i, s2.corners]);
    }
    const sure = await page.evaluate(() => window.kuedroTest.photo.filled());
    const maybe = await page.evaluate(() => window.kuedroTest.photo.maybe());
    check((await page.$$("#photoViews .btn")).length === 3 && await page.isVisible("#photoFocal"), "photo 3/4: a tab for each photo, with the perspective slider");
    check(sure.length >= 8 && sure.every((k) => real.includes(k)) && real.every((k) => sure.includes(k) || maybe.includes(k)),
      `photo 3/4: the cubes seen for sure are all real, and every real one is sure or hidden (${sure.length} sure, ${maybe.length} hidden, ${real.length} real)`);
    // a tap on a cube's dot corrects it: with a piece -> hidden, and back by two more taps
    const dot = await page.evaluate(() => window.kuedroTest.photo.filled().map((k) => window.kuedroTest.photo.dotOf(k)).find(Boolean));
    if (dot) {
      await page.mouse.click(dot.x, dot.y);
      const after = await page.evaluate(() => window.kuedroTest.photo.filled().length);
      await page.mouse.click(dot.x, dot.y); await page.mouse.click(dot.x, dot.y);
      const again = await page.evaluate(() => window.kuedroTest.photo.filled().length);
      check(after === sure.length - 1 && again === sure.length, `photo 3/4: a tap on a dot corrects its cube (${sure.length} → ${after} → ${again})`);
    } else check(false, "photo 3/4: a dot to tap");
    await page.click("#photoBuild");
    await page.waitForFunction(() => ["yes", "no", "unknown", "cells"].includes(window.kuedroTest.photo.verdict()), null, { timeout: 60000 });
    const v3 = await page.evaluate(() => window.kuedroTest.photo.verdict());
    const placed3 = await page.evaluate(() => window.kuedroTest.photo.placed());
    check(v3 === "yes" && sure.every((k) => placed3.includes(k)), `photo 3/4: «Controlla» finds a solution keeping the cubes seen (${v3}, ${placed3.length} cells laid)`);
    await ctx.close();
  }
});

section("foto-angoli", "Foto 3/4: angoli trovati da soli", async () => {
  let ctx, page;
  // The corners found by themselves: the whole cube built (with the hints), photographed from two corners
  {
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 }, hasTouch: true }));
    await page.goto(url + "?advanced=1&goal=Cube4x4x4&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await solveWithHints(page);
    await page.click("#solvedClose");
    const shots = [];
    for (const k of [2, 4]) {
      await page.evaluate((k2) => window.kuedroTest.view(k2), k);
      await page.waitForTimeout(1500);
      shots.push(await page.evaluate(() => window.kuedroTest.snapshot()));
    }
    await page.evaluate(() => window.kuedroTest.restart());
    await page.click("#goalBtn");
    await page.click("#photoBtn");
    const off = [];
    for (const [i, s2] of shots.entries()) {
      await page.evaluate((u) => window.kuedroTest.photo.addView(u), s2.url);
      const info = await page.evaluate((i2) => window.kuedroTest.photo.viewInfo(i2), i);
      // the cube is the same from any side: the corners in any turn
      off.push(Math.min(...[0, 1, 2, 3].map((sh) => Math.max(...info.corners.map((c, j) => Math.hypot(c[0] - s2.corners[(j + sh) % 4][0], c[1] - s2.corners[(j + sh) % 4][1]))))));
    }
    const kept = (await page.evaluate(() => window.kuedroTest.photo.filled().length + window.kuedroTest.photo.maybe().length));
    check(off.every((d) => d < 40) && kept === 64, `photo 3/4: the corners are found by themselves (off by ${off.map(Math.round).join(", ")} px, ${kept} of 64 cubes kept)`);
    await ctx.close();
  }
});

section("foto-strati", "Foto a strati: griglie segnate a mano sul cubo", async () => {
  let ctx, page;
  // A figure with layers: the grids of the layers marked by hand; the cube with pieces of its stored solution
  const cube = goalsJson.find((g) => g.name === "Cube4x4x4").solution;
  const built = ["X", "T", "U"].flatMap((n2) => cube[n2]).map((c) => c.join());
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.goto(url + "?advanced=1&goal=Cube4x4x4");
  await page.waitForSelector("#tray .card", { state: "attached" });
  await page.click("#goalBtn");
  await page.click("#photoBtn");
  check(!(await page.isVisible("#photoLayers")) && !(await page.isVisible("#photoInvert")) && /tre quarti/.test(await page.textContent("#photoHelp")),
    "photo: a figure on more levels has no layer photos, only photos at an angle");
  await page.evaluate((b) => window.kuedroTest.photo.setFilled(b), built);
  await page.click("#photoBuild");
  await page.waitForFunction(() => ["yes", "no", "unknown", "cells"].includes(window.kuedroTest.photo.verdict()), null, { timeout: 60000 });
  const v2 = await page.evaluate(() => window.kuedroTest.photo.verdict());
  const placed2 = await page.evaluate(() => window.kuedroTest.photo.placed());
  check(v2 === "yes" && JSON.stringify(placed2) === JSON.stringify(built.slice().sort()), `photo: on the cube too a whole solution keeps what was built (${v2}, ${placed2.length} cells)`);
  await ctx.close();
});
