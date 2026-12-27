import { check, open, section, settle } from "./harness.mjs";

section("gatto", "Il gatto: arriva se non si fanno mosse, sposta i pezzi, ↶ li rimette, un tocco lo fa scappare", async () => {
  const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } }, "?goal=Cube4x4x4&shadows=0");
  const board = () => page.evaluate(() => window.kuedroTest.onBoard());
  const cat = () => page.evaluate(() => window.kuedroTest.cat());
  const until = (what) => page.waitForFunction((k) => window.kuedroTest.cat()[k], what, { timeout: 30000 }).then(() => true, () => false);
  const gone = () => page.waitForFunction(() => !window.kuedroTest.cat().here, null, { timeout: 30000 }).then(() => true, () => false);
  const wait = (s) => page.evaluate((n) => window.kuedroTest.waited(n), s);
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const lay = async () => { await page.evaluate(() => window.kuedroTest.layStored(["T", "X", "Y"])); await settle(page); };

  await wait(1000);
  await frames();
  check(!(await cat()).here, "cat: with no piece placed it does not come");
  await lay();
  const before = await board();
  await wait(100);
  await frames();
  check(!(await cat()).here, "cat: not before its time");
  await wait(1000);
  check(await until("visible"), "cat: after a while with no move it comes");
  check((await until("struck")) && (await board()) !== before && (await page.textContent("#toast")).includes("gatto"), "cat: it throws the pieces about, and it is told");
  check((await gone()) && !(await cat()).visible, "cat: then it goes away");
  const after = await board();
  await wait(1000);
  await frames();
  check(!(await cat()).here && after === (await board()), "cat: it does not come again until the player moves");
  await page.click("#undo");
  check((await board()) === before, "cat: one ↶ puts every piece back");

  await settle(page);
  await wait(1000);
  await until("visible");
  await page.mouse.click(30, 400);
  check((await cat()).fled && (await gone()) && (await board()) === before, "cat: a touch before it strikes sends it away, the pieces as they were");

  await page.click("#settingsBtn");
  await page.click("#setCat");
  await page.click("#settingsClose");
  await lay();
  await wait(1000);
  await frames();
  check(!(await cat()).here && (await page.evaluate(() => window.kuedroTest.settings().cat)) === false, "cat: switched off in ⚙ it does not come");
  await ctx.close();
});
