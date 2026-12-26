import { check, devices, hint, open, section, solveWithHints } from "./harness.mjs";

section("quadrato", "Telefono: scelta del Quadrato, anteprima, conteggio soluzioni (database e locale)", async () => {
  let ctx, page;
  // Phone: pick another target figure and solve it following the hints.
  ({ ctx, page } = await open({ ...devices["Pixel 7"] }));
  await (await page.$$("#goalGrid .card"))[0].tap();
  await page.waitForURL(/goal=Square8x8/);
  await page.waitForSelector("#tray .card", { state: "attached" });
  await page.waitForFunction(() => window.kuedroTest.preview().open && !window.kuedroTest.preview().busy, null, { timeout: 10000 });
  {
    const pv = await page.evaluate(() => window.kuedroTest.preview());
    check(pv.source === "db" && pv.total === 1 && pv.index === 0 && (await page.inputValue("#pvIndex")) === "1" && (await page.textContent("#pvGoal")).includes("Quadrato"),
      `phone: a figure chosen opens the solution to play, with its number in the database (${JSON.stringify({ ...pv, solution: !!pv.solution })})`);
  }
  await page.tap("#pvBack");
  check(await page.isVisible("#goalPanel") && !(await page.isVisible("#previewPanel")) && (await page.textContent("#goalChosen")).includes("Quadrato") && await page.isVisible("#photoBtn"),
    "phone: from the solution back to the menu, with the photos to import and «Gioca»");
  check((await page.isDisabled("#goalPlay")) && /riconosciuti dalle foto/.test(await page.textContent("#goalImported")), "phone: «Gioca» is off until the photos are recognised, and the menu says so");
  await page.tap("#goalClose");
  check(!(await page.isVisible("#goalPanel")), "phone: ✕ closes the menu for a free game");
  check((await page.textContent("#goalName")).includes("Quadrato"), "phone: the square is loaded");
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  check(!(await page.isVisible("#goalPanel")), "phone: with a figure in the address the picker stays closed");
  for (let i = 0; i < 4; i++) { await hint(page); await page.evaluate(() => window.kuedroTest.placeHint()); await page.waitForTimeout(150); }
  // the hints may lay a piece where no solution of the stand-in database has it: then it counts on the
  // device ("nessuna nel database"), never «Nessuna soluzione» for a board that still has some
  await page.waitForFunction(() => /Soluzioni nel database: \d|Soluzioni possibili: (più di )?\d.*nessuna nel database/.test(document.getElementById("solCount").textContent), null, { timeout: 30000 });
  check(!/Nessuna soluzione/.test(await page.textContent("#solCount")), "phone: pieces laid by the hints never give «Nessuna soluzione»");
  check(true, "phone: the database's count for the pieces placed shows: " + (await page.textContent("#solCount")));
  // counted on the device only when asked in the settings
  await page.tap("#settingsBtn");
  await page.tap("#setSolLocal");
  await page.tap("#settingsClose");
  await page.waitForFunction(() => /Soluzioni possibili: \d/.test(document.getElementById("solCount").textContent), null, { timeout: 30000 });
  check(true, "phone: the count of possible solutions on the device shows: " + (await page.textContent("#solCount")));
  await page.tap("#settingsBtn");
  await page.tap("#setSolLocal");
  await page.tap("#settingsClose");
  await solveWithHints(page);
  check(await page.isVisible("#solved"), "phone: the hints solve the square");
  check(/ 1 soluzione nel database/.test(await page.textContent("#solvedInfo")), "phone: the solved banner shows the database's count, not the file's: " + (await page.textContent("#solvedInfo")));
  await ctx.close();
});
