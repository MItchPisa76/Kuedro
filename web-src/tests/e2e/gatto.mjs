import { check, open, section, settle } from "./harness.mjs";

section("gatto", "Il gatto: le modalità, ↶, scacciarlo con e senza danni permanenti, ⚙", async () => {
  const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } }, "?goal=Cube4x4x4&shadows=0&catMode=zampata&catStays=0");
  const board = () => page.evaluate(() => window.kuedroTest.onBoard());
  const cat = () => page.evaluate(() => window.kuedroTest.cat());
  const until = (what, arg) => page.waitForFunction(what, arg, { timeout: 30000, polling: "raf" }).then(() => true, () => false);
  const visible = () => until(() => window.kuedroTest.cat().visible);
  const struck = (n = 1) => until((k) => window.kuedroTest.cat().hit >= k, n);
  const gone = () => until(() => !window.kuedroTest.cat().here);
  const wait = (s) => page.evaluate((n) => window.kuedroTest.waited(n), s);
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // Escape: a click of before may have chosen a piece thrown there, and the cat leaves the chosen one alone
  const lay = async () => { await page.keyboard.press("Escape"); await page.evaluate(() => window.kuedroTest.layStored(["T", "X", "Y"])); await settle(page); };
  /** A touch on the cat where it is seen, as soon as no piece hides it. */
  const touchCat = () => until(() => {
    const at = window.kuedroTest.catSeen();
    if (!at) return false;
    const { x, y } = at, o = { clientX: x, clientY: y, bubbles: true, pointerId: 1, isPrimary: true };
    for (const type of ["pointerdown", "pointerup"]) document.getElementById("view").dispatchEvent(new PointerEvent(type, o));
    return true;
  });
  const set = async (click) => { await page.click("#settingsBtn"); await page.click(click); await page.click("#settingsClose"); };

  await wait(1000);
  await frames();
  check(!(await cat()).here, "cat: with no piece placed it does not come");
  await lay();
  const before = await board();
  await wait(100);
  await frames();
  check(!(await cat()).here, "cat: not before its time");
  await wait(1000);
  check(await visible(), "cat: after a while with no move it comes");
  /** The piece it hits is under its paw: the cat goes where the piece is. */
  const close = async (what) => { const { gaps } = await cat(); check(gaps.length > 0 && gaps.every((g) => g < 0.8), `cat: it goes to the piece it hits, ${what} (${gaps.map((g) => g.toFixed(2))} of its length)`); };
  check((await struck()) && (await board()) !== before && (await page.textContent("#toast")).includes("gatto"), "cat: it throws the pieces about, and it is told");
  check((await gone()) && !(await cat()).visible, "cat: then it goes away");
  const after = await board();
  await wait(1000);
  await frames();
  check(!(await cat()).here && after === (await board()), "cat: it does not come again until the player moves");
  await page.click("#undo");
  check((await board()) === before, "cat: one ↶ puts every piece back");

  await settle(page);
  await wait(1000);
  await visible();
  const turn = async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 10, { steps: 4 }); await page.mouse.up(); };
  await turn(30, 400);
  const on = await page.waitForFunction(() => window.kuedroTest.catSeen(), null, { timeout: 30000, polling: "raf" }).then((h) => h.jsonValue());
  await turn(on.x, on.y);
  check((await cat()).here && !(await cat()).fled, "cat: turning the view does not send it away, even from on it");
  await touchCat();
  check((await cat()).fled && (await board()) === before, "cat: a tap on it before it strikes sends it away, the pieces as they were");
  await page.mouse.move(700, 560);
  check((await until(() => window.kuedroTest.cat().hissing)) && (await until(() => document.getElementById("toast").textContent.includes("soffia"))), "cat: it comes back to hiss at the pointer");
  check((await gone()) && (await board()) === before, "cat: and runs away again, no piece touched");

  // its section in ⚙: every option, the switch at the top right
  {
    await page.click("#settingsBtn");
    const at = await page.evaluate(() => {
      const box = document.getElementById("plugin-gatto"), b = box.getBoundingClientRect(), c = document.getElementById("setCat").getBoundingClientRect();
      return { right: b.right - c.right, top: c.top - b.top, half: b.width / 2, rows: [...box.querySelectorAll(".setrow")].map((r) => r.dataset.set).join() };
    });
    check(at.rows === "cat,catAfter,catMode,catStays,catPermanent" && at.right < 40 && at.top < 30, `cat: a section in ⚙ with all its options, «Abilita» at the top right (${JSON.stringify(at)})`);
    await page.click("#settingsClose");
  }

  // one piece at a time, a wash in between; a touch on the cat puts the figure back
  const buttons = await page.$$eval("#setCatMode button", (bs) => bs.map((b) => b.dataset.v));
  check(String(buttons) === String(["caso", ...(await cat()).modes]), `cat: a button in ⚙ for each mode (${buttons})`);
  await set("#setCatMode [data-v=uno]");
  await lay(); // a change of the game: it may come again
  await wait(1000);
  check((await struck()) && (await cat()).hit === 1 && (await until(() => window.kuedroTest.cat().resting)), "cat: «uno» throws one piece, then washes or rests");
  // a click: far from it an ambush there, near it a hiss
  const { x: cx } = (await cat()).at, far = cx < 500 ? 960 : 40;
  await page.mouse.click(far, 560);
  check(await until(() => window.kuedroTest.cat().lurking), "cat: a click far from it, it gets ready to leap");
  check(await until((x) => Math.abs(window.kuedroTest.cat().at.x - x) < 260, far), "cat: and leaps there");
  const beside = await page.waitForFunction(() => {
    const { at } = window.kuedroTest.cat(), seen = window.kuedroTest.catSeen();
    if (!seen) return false;
    for (let r = 30; r < 200; r += 5) for (const s of [-1, 1]) {
      const x = at.x + r * s, o = { clientX: x, clientY: at.y, bubbles: true, pointerId: 1, isPrimary: true };
      if (document.elementFromPoint(x, at.y) !== document.getElementById("view") || window.kuedroTest.onCat(x, at.y)) continue;
      for (const type of ["pointerdown", "pointerup"]) document.getElementById("view").dispatchEvent(new PointerEvent(type, o));
      return true;
    }
    return false;
  }, null, { timeout: 30000, polling: "raf" }).then(() => true, () => false);
  check(beside && (await until(() => window.kuedroTest.cat().hissing)) && !(await cat()).fled, "cat: a click near it, it hisses and stays");
  check((await struck(2)) && (await cat()).hit === 2, "cat: then another piece");
  await close("one after the other");
  await until(() => window.kuedroTest.cat().resting);
  await touchCat();
  check((await cat()).fled && (await board()) === before && (await page.textContent("#toast")).includes("com'era"), "cat: a touch on it sends it away, the figure as before");
  await gone();

  // everything, then it plays until the pieces are back; with lasting damage they stay where they are
  await set("#setCatMode [data-v=tutto]");
  await set("#setCatPermanent");
  await lay();
  await wait(1000);
  await struck();
  const placed = before.split("|").length;
  check((await cat()).hit === placed, `cat: «tutto» throws every piece (${(await cat()).hit} of ${placed})`);
  const reacts = (kind) => until((k) => ["U", "W", "Z", "V", "N", "F", "L", "P", "O", "Jolly"].some((n) => window.kuedroTest.reaction(n)?.kind === k), kind);
  const loose = (await board()).split("|").length;
  check(await reacts("scratch"), "cat: it scratches a piece round the figure");
  check(await until((n) => window.kuedroTest.onBoard().split("|").length < n || ["U", "W", "Z", "V", "N", "F", "L", "P", "O", "Jolly"].some((p) => window.kuedroTest.reaction(p)?.kind === "play"), loose), "cat: then it moves it or takes it away");
  await close("round the figure too");
  const thrown = await board();
  await page.evaluate(() => window.kuedroTest.sendAway());
  check((await cat()).fled && (await board()) === thrown, "cat: sent away with lasting damage, the pieces stay out");
  await gone();
  await page.click("#undo");
  check((await board()) === before, "cat: ↶ puts them back all the same");
  await settle(page);
  await wait(1000);
  await struck();
  await page.click("#undo");
  check((await gone()) && (await board()) === before, "cat: the pieces back in the figure, it stops playing and goes");

  await set("#setCat");
  await lay();
  await wait(1000);
  await frames();
  check(!(await cat()).here && (await page.evaluate(() => window.kuedroTest.settings().cat)) === false, "cat: switched off in ⚙ it does not come");
  await ctx.close();
});
