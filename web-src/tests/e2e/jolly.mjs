import { browser, check, open, section, trackErrors, url } from "./harness.mjs";

section("jolly", "La scelta della forma del jolly lascia vedere la figura (telefono, telefono girato, desktop)", async () => {
  for (const [name, width, height] of [["phone", 390, 844], ["small phone", 360, 640], ["phone on its side", 667, 375], ["desktop", 1280, 800]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await ctx.newPage();
    trackErrors(page);
    await page.goto(url + "?advanced=1&db=off&fresh=1");
    await page.waitForFunction(() => window.kuedroTest);
    const box = (sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width }; }, sel);
    await page.click("#goalClose");
    const jolly = page.locator("#tray .card").last();
    await jolly.click();
    await page.waitForFunction(() => window.kuedroTest.settled());
    const p = await box("#jollyPanel"), { fa } = await page.evaluate(() => window.kuedroTest.cam());
    const apart = p.left >= fa.right || p.right <= fa.left || p.top >= fa.bottom;
    check(p.width > 0 && apart, `jolly, ${name}: the forms open beside the figure, not over it`);
    check(fa.right - fa.left >= 200 && fa.bottom - fa.top >= 180, `jolly, ${name}: room for the figure (${Math.round(fa.right - fa.left)} x ${Math.round(fa.bottom - fa.top)})`);
    const last = page.locator("#jollyGrid .card").last();
    const form = await last.locator(".card__label").textContent();
    await last.click(); // scrolls to it
    check((await page.textContent("#pieceName")).includes(form) && (await page.isVisible("#jollyPanel")), `jolly, ${name}: the last form can be reached and chosen (${form})`);
    await page.click("#jollyClose");
    check(!(await page.isVisible("#jollyPanel")) && (await page.isVisible("#controls")), `jolly, ${name}: closed, the controls are there`);
    await ctx.close();
  }
  // a flat figure offers only the flat forms, the others all of them
  for (const [goal, n, first] of [["Square8x8", 8, "MI"], ["Triangle", 8, "MI"], ["Cube4x4x4", 16, "L3D1"]]) {
    const { ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, `?goal=${goal}&fresh=1`);
    await page.evaluate(() => document.getElementById("goalClose").click());
    await page.locator("#tray .card").last().click();
    const names = await page.$$eval("#jollyGrid .card__label", (l) => l.map((e) => e.textContent));
    check(names.length === n && names.some((x) => x.includes("3D")) === (n === 16), `jolly, ${goal}: ${n} forms offered (${names})`);
    check((await page.textContent("#pieceName")) === `Jolly · ${first}`, `jolly, ${goal}: it starts as ${first}`);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${goal}.png` });
    await ctx.close();
  }
});
