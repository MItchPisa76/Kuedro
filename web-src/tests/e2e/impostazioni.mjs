import { check, open, section, url } from "./harness.mjs";

section("impostazioni", "Impostazioni ⚙: ombre, sfondo, aiuti, sensibilità, Ripristina, parametri URL", async () => {
  let ctx, page;
  // Settings (⚙): shadows, hint levels, sensitivity; kept across visits.
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.click("#goalClose");
  // a piece selected, then the menu open: the input goes to the menu
  await (await page.$$("#tray .card"))[0].click();
  const p0 = await page.evaluate(() => window.kuedroTest.piece("X"));
  await page.click("#settingsBtn");
  check(await page.isVisible("#settingsPanel") && !(await page.isVisible("#goalPanel")), "settings: the gear opens the settings panel");
  {
    const sl = await page.$("#setSens");
    await sl.scrollIntoViewIfNeeded();
    const bb = await sl.boundingBox();
    await page.mouse.click(bb.x + bb.width * 0.95, bb.y + bb.height / 2); // the mouse on the slider: the slider moves
    const v = Number(await page.inputValue("#setSens"));
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    const p1 = await page.evaluate(() => window.kuedroTest.piece("X"));
    check(v > 1.5 && JSON.stringify(p1.pos) === JSON.stringify(p0.pos) && JSON.stringify(p1.rot) === JSON.stringify(p0.rot),
      `settings: with the menu open the mouse and keys work the menu, not the piece (slider ${v}, piece ${p0.pos} -> ${p1.pos})`);
    await page.click("#settingsClose");
    await page.click("#settingsBtn");
    await page.mouse.click(1150, 500); // on the scene, beside the panel
    const stillThere = await page.evaluate(() => window.kuedroTest.piece("X"));
    check(!(await page.isVisible("#settingsPanel")) && JSON.stringify(stillThere.pos) === JSON.stringify(p0.pos), "settings: a click on the scene only closes the menu");
    await page.click("#settingsBtn");
    await page.keyboard.press("Escape");
    check(!(await page.isVisible("#settingsPanel")), "settings: Esc closes the menu");
    await page.click("#settingsBtn");
    await page.click("#setReset");
  }
  check(await page.isVisible("#colorPick") && await page.isVisible("#ctlGestures"), "settings: colour and controls are in the settings panel");
  let st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.shadows && st.shadowMap && st.floor && st.hints === 2, "settings: shadows on and hints on 'Posizione' by default");
  const fd = await page.evaluate(() => window.kuedroTest.floorDepth());
  check(!fd.depthWrite && fd.renderOrder < 0, "settings: the shadow floor does not cut the pieces that go below level 0 (" + JSON.stringify(fd) + ")");
  await page.click("#setShadows");
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(!st.shadows && !st.shadowMap && !st.floor, "settings: shadows off turns the shadow map and the floor off");
  check(st.clear === "#ece0c8", "settings: the default background is beige (" + st.clear + ")");
  await page.click('#bgSwatches [data-bg="#c9d4e0"]');
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.clear === "#c9d4e0" && st.bg === "#c9d4e0", "settings: a background swatch changes the background (" + st.clear + ")");
  await page.$eval("#bgPick", (el) => { el.value = "#336699"; el.dispatchEvent(new Event("change")); });
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.clear === "#336699", "settings: the background picker works on change too (" + st.clear + ")");
  await page.click("#bgDefault");
  // «Luce»: intensity and colour, on the board and on the cards' pictures
  const lamps = () => page.evaluate(() => window.kuedroTest.lamps());
  const lit0 = await lamps();
  await page.fill("#setLight", "150");
  await page.$eval("#lightPick", (el) => { el.value = "#ffcc88"; el.dispatchEvent(new Event("input")); });
  const lit = await lamps();
  check(lit.every((l, i) => Math.abs(l.intensity / lit0[i].intensity - 1.5) < 0.001 && l.color === "#ffcc88") && (await page.textContent("#setLightOut")) === "150%",
    `settings: the light stronger and coloured, on the board and on the cards (${JSON.stringify(lit)})`);
  await page.click("#lightDefault");
  check((await lamps()).every((l) => l.color === "#ffffff"), "settings: «Bianca» gives the white light back");
  // the Kuedro logo printed on the square piece
  const logo = () => page.evaluate(() => window.kuedroTest.logoColor());
  const pickLogo = (c) => page.$eval("#logoPick", (el, v) => { el.value = v; el.dispatchEvent(new Event("input")); }, c);
  const gold = await logo();
  await pickLogo("#2244cc");
  check(gold === "#dba34d" && (await logo()) === "#2244cc", `settings: the logo on the square piece changes colour (${gold}, ${await logo()})`);
  await page.click("#logoDefault");
  check((await logo()) === gold, "settings: «Oro» gives the gold logo back");
  await pickLogo("#2244cc");
  await page.click("#setHelp");
  await page.click("#settingsClose");
  await (await page.$$("#tray .card"))[1].click();
  check(await page.isVisible("#controls") && !(await page.isVisible(".gesturehelp")), "settings: the gesture instructions can be turned off");
  await page.click("#settingsBtn");
  await page.click("#setHelp");
  await page.click("#settingsClose");
  check(await page.isVisible(".gesturehelp"), "settings: and back on");
  await page.click("#settingsBtn");
  await page.fill("#setSens", "2");
  await page.dispatchEvent("#setSens", "input");
  await page.click('#setHints [data-level="0"]');
  check(!(await page.isVisible("#hint")), "settings: hints 'Nessuno' hides Aiuto");
  await page.evaluate(() => sessionStorage.clear()); // the settings kept, the pieces not (the hints below start from an empty board)
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.light === 150 && Math.abs((await lamps())[0].intensity / lit0[0].intensity - 1.5) < 0.001, "settings: the light kept after a reload");
  check((await logo()) === "#2244cc", "settings: the logo's colour kept after a reload");
  check(!st.shadows && !st.shadowMap && st.sens === 2 && st.hints === 0 && !(await page.isVisible("#hint")), "settings: kept after a reload");
  if (await page.isVisible("#goalClose")) await page.click("#goalClose"); // the pieces of the session are back: no picker
  await page.click("#settingsBtn");
  await page.click('#setHints [data-level="1"]');
  await page.click("#settingsClose");
  let n = await page.evaluate(() => window.kuedroTest.hintCount());
  await page.click("#hint");
  await page.waitForFunction((k) => window.kuedroTest.hintCount() > k, n, { timeout: 15000 });
  check(!(await page.evaluate(() => window.kuedroTest.hint())) && (await page.textContent("#progress")).trim().startsWith("0"),
    "settings: hints 'Pezzo' names a piece without showing a place or moving it");
  await page.click("#settingsBtn");
  await page.click('#setHints [data-level="3"]');
  await page.click("#settingsClose");
  n = await page.evaluate(() => window.kuedroTest.hintCount());
  await page.click("#hint");
  await page.waitForFunction((k) => window.kuedroTest.hintCount() > k, n, { timeout: 15000 });
  await page.waitForTimeout(200);
  check((await page.textContent("#progress")).trim().startsWith("1 "), "settings: hints 'Metti' puts the piece in place: " + (await page.textContent("#progress")).trim());
  await page.click("#settingsBtn");
  await page.click("#setReset");
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(JSON.stringify(await lamps()) === JSON.stringify(lit0), "settings: Ripristina brings the light back");
  check((await logo()) === gold, "settings: Ripristina brings the gold logo back");
  check(st.shadows && st.shadowMap && st.sens === 1 && st.hints === 2 && await page.isVisible("#hint"), "settings: Ripristina brings the defaults back");
  // how hard each figure is, on its card
  const badges = () => page.$$eval("#goalGrid .card__difficulty", (l) => l.filter((e) => e.offsetParent).map((e) => e.textContent));
  await page.click("#settingsClose");
  await page.click("#goalBtn");
  const judged = () => page.waitForFunction(() => [...document.querySelectorAll("#goalGrid .card__difficulty")].every((e) => e.offsetParent), null, { timeout: 60000 }).then(() => true, () => false);
  const by = async (id) => {
    await page.click("#settingsBtn");
    await page.click(`#setDifficulty [data-v="${id}"]`);
    await page.click("#settingsClose");
    await page.click("#goalBtn");
  };
  const zones = "Media,Media,Molto difficile,Molto difficile,Difficile,Molto difficile,Facile";
  check((await judged()) && (await badges()).join() === zones, `settings: each figure's card says how hard it is, by its zones (${await badges()})`);
  await by("both");
  check((await judged()) && (await badges()).join() === "Media,Media,Difficile,Molto difficile,Molto difficile,Molto difficile,Facile", `settings: by zones and tries together (${await badges()})`);
  await by("tries");
  check((await judged()) && (await badges()).join() === "Media,Facile,Difficile,Molto difficile,Molto difficile,Molto difficile,Media", `settings: by the tries of the simulated player (${await badges()})`);
  const cube = await page.evaluate(async () => { // ten games, the cube done at once
    const { shapeCodeOf } = await import(new URL("js/figures.js", location.href).href);
    const goals = await (await fetch("data/goals.json")).json();
    return shapeCodeOf(goals.find((g) => g.name === "Cube4x4x4"));
  });
  await page.route("**/times", (r) => r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { times: [[cube, 13, 40, 10]] } }));
  await by("times");
  check((await judged()) && (await badges()).join() === zones.replace("Molto difficile", "Facile"), `settings: by the times of the players, where there are enough games (${await badges()})`);
  await by("off");
  check((await badges()).length === 0, "settings: «Nascondi» takes the difficulty off the cards");
  await ctx.close();
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.goto(url + "?advanced=1&goal=Square8x8&shadows=0&hints=3&light=999&lightColor=88aaff&logoColor=fff");
  await page.waitForSelector("#tray .card", { state: "attached" });
  st = await page.evaluate(() => window.kuedroTest.settings());
  check(st.light === 200 && (await page.evaluate(() => window.kuedroTest.lamps()))[0].color === "#88aaff", "settings: ?light= (within its limits) and ?lightColor= in the address");
  check((await page.evaluate(() => window.kuedroTest.logoColor())) === "#ffffff", "settings: ?logoColor= in the address");
  check(!st.shadowMap && st.hints === 3, "settings: ?shadows=0&hints=3 in the address win");
  await ctx.close();
});
