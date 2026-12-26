import { check, open, section, settle } from "./harness.mjs";

section("volo", "I pezzi volano dalla loro carta del vassoio al posto, e tornano sulla carta", async () => {
  const { ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, "?goal=Cube4x4x4");
  await page.evaluate(() => document.getElementById("goalClose").click());
  await page.waitForSelector("#tray .card", { state: "visible" });
  await settle(page);
  /** Every frame of a piece's flight home, from «Vassoio» or a new game to the pieces at rest. */
  const flightHome = (name, how) => page.evaluate(async ([n, act]) => {
    const t = window.kuedroTest, out = [];
    if (act === "tray") document.getElementById("toTray").click(); else t.restart();
    for (let i = 0; i < 2000; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      out.push(t.offCard(n));
      if (i > 2 && t.settled()) break;
    }
    return out.filter((s) => s.visible);
  }, [name, how]);
  // taken: sampled from the page while the click lands
  await page.evaluate(() => {
    window.flight = [];
    const step = () => { const s = window.kuedroTest.offCard("T"); if (s.visible) window.flight.push(s); if (!window.flightOver) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  const box = await (await page.$$("#tray .card"))[1].boundingBox(); // the T
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await settle(page);
  const out = await page.evaluate(() => { window.flightOver = true; return window.flight; });
  const first = out[0], far = out[out.length - 1];
  check(out.length > 2 && first.px < far.px * 0.7 && first.scale < far.scale && far.scale === 1,
    `flight: a piece taken leaves from its card, small, and grows to its size (${JSON.stringify([first, far])})`);
  const back = await flightHome("T", "tray"), end = back[back.length - 1];
  check(back.length > 2 && back[0].px > end.px && end.px < 40 && end.scale < 0.9, `flight: sent back, it ends on its card (${JSON.stringify([back[0], end])})`);
  check((await page.evaluate(() => window.kuedroTest.offCard("T").inTray && !window.kuedroTest.returning().length)), "flight: then its picture is on the card again");
  // every piece at once: a new game sends them all home
  await page.evaluate(() => window.kuedroTest.layStored(["O"]));
  await settle(page);
  const home = await flightHome("X", "restart");
  check(home.length > 2 && home[home.length - 1].px < 40, "flight: a new game sends the pieces back to their cards");
  await ctx.close();
});
