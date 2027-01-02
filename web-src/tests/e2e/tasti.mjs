import { check, devices, open, section, settle } from "./harness.mjs";

section("tasti", "⚙ «Tastiera»: cambiare un tasto, lo scambio, Esc, ricarica, Ripristina, versione semplice", async () => {
  const desktop = { viewport: { width: 1280, height: 800 } };
  let { ctx, page } = await open(desktop);
  const pos = () => page.evaluate(() => JSON.stringify(window.kuedroTest.piece("X").pos));
  const rot = () => page.evaluate(() => JSON.stringify(window.kuedroTest.piece("X").rot));
  const key = (id) => page.textContent(`#keysList [data-key="${id}"]`);
  const panel = async () => { await page.click("#settingsBtn"); if (!(await page.isVisible("#keysList"))) await page.click("#keysBox summary"); };
  /** Whether a key moves the piece, and whether it turns it. */
  const does = async (k) => {
    const p = await pos(), r = await rot();
    await page.keyboard.press(k);
    await settle(page);
    return `${(await pos()) !== p ? "move" : ""}${(await rot()) !== r ? "turn" : ""}`;
  };
  await page.click("#goalClose");
  await (await page.$$("#tray .card"))[0].click();
  await settle(page);
  check((await does("ArrowLeft")) === "move" && /turn/.test(await does("a")), "keys: from the start the arrow moves, A turns");

  await panel();
  const before = await pos();
  await page.click('[data-key="left"]');
  await page.keyboard.press("a");
  check((await key("left")) === "A" && (await key("turnL")) === "←" && (await pos()) === before, `keys: A goes to «Sinistra», whose arrow goes to «Volta» (${await page.textContent("#keysNote")})`);
  await page.click('[data-key="hint"]');
  await page.keyboard.press("Escape");
  check((await key("hint")) === "H" && (await page.isVisible("#settingsPanel")), "keys: Esc leaves the key of before, and the panel open");
  await page.click('[data-key="hint"]');
  await page.keyboard.press("F5");
  check(/non si può usare/.test(await page.textContent("#keysNote")) && (await key("hint")) === "Premi un tasto…", "keys: a key of the browser is refused, another one is waited for");
  await page.keyboard.press("Space");
  check((await key("hint")) === "Barra spaziatrice" && (await key("swap")) === "H", "keys: the space bar can be given, and does not press the button again");
  check((await page.getAttribute("#hint", "title")) === "Suggerimento (Barra spaziatrice)" && (await page.getAttribute('[data-rot="turnL"]', "title")) === "Volta a sinistra (←)", "keys: the titles of the buttons say the new keys");
  await page.click("#settingsClose");
  await page.click("#toTray");
  await (await page.$$("#tray .card"))[0].click();
  await settle(page);
  check((await does("a")) === "move" && /turn/.test(await does("ArrowLeft")), "keys: in the game the two keys are swapped");

  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  await panel();
  check((await key("left")) === "A" && (await key("hint")) === "Barra spaziatrice", "keys: kept after a reload");
  await page.click("#keysReset");
  check((await key("left")) === "←" && (await key("turnL")) === "A" && !(await page.isVisible("#keysReset")), "keys: «Tasti di partenza»");
  await page.click('[data-key="undo"]');
  await page.keyboard.press("u");
  check((await key("undo")) === "U", "keys: a second key for «Annulla»");
  await page.click("#setReset");
  check((await key("undo")) === "—", "keys: «Ripristina» too");
  await ctx.close();

  // the simple game, where the profile chooses the rows: this one is always there
  ({ ctx, page } = await open(desktop, "simple"));
  if (await page.isVisible("#goalClose")) await page.click("#goalClose");
  await panel();
  check(await page.isVisible('[data-key="left"]'), "keys: in the simple game too");
  await ctx.close();
  ({ ctx, page } = await open(devices["Pixel 7"]));
  await page.tap("#goalClose");
  await page.tap("#settingsBtn");
  check((await page.isVisible("#settingsPanel")) && !(await page.isVisible("#keysBox")), "keys: not on a phone");
  await ctx.close();
});
