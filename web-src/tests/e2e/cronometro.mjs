import { check, open, section, solveWithHints } from "./harness.mjs";

section("cronometro", "il cronometro della sfida: parte, si ferma con un menu aperto, riprende, ricomincia", async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 800 }, hasTouch: true }, "?goal=Cube4x4x4&shadows=0");
  const seconds = async () => (await page.textContent("#timer")).replace(/^\D+/, "").split(":").reduce((t, n) => t * 60 + Number(n), 0);
  const reaches = (n) => page.waitForFunction((min) => { const [m, s] = document.getElementById("timer").textContent.replace(/^\D+/, "").split(":").map(Number); return m * 60 + s >= min; }, n, { timeout: 20000 }).then(() => true, () => false);
  /** Whether it stands still for more than a second. */
  const still = async () => { await page.waitForTimeout(150); const t = await seconds(); await page.waitForTimeout(1300); return (await seconds()) === t; };

  check(await page.isHidden("#timer"), "timer: none in a free game");
  await page.click("#goalBtn");
  await page.click("#chStart");
  await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return !p.busy && p.solution; }, null, { timeout: 10000 });
  while (+(await page.textContent("#pvCount")) > 11) await page.click("#pvLess");
  while (+(await page.textContent("#pvCount")) < 11) await page.click("#pvMore");
  await page.click("#pvPlay");
  await page.waitForSelector("#timer:not(.hidden)");
  check((await seconds()) <= 1 && (await reaches(2)), "timer: it starts with the challenge and goes on");

  for (const [name, show, hide] of [["the settings", "#settingsBtn", "#settingsClose"], ["the figures", "#goalBtn", "#goalClose"], ["About", "#aboutBtn", "#aboutClose"]]) {
    await page.click(show);
    check(await still(), `timer: stopped with ${name} open (${await page.textContent("#timer")})`);
    const before = await seconds();
    await page.click(hide);
    check((await seconds()) <= before + 1 && (await reaches(before + 1)), `timer: it goes on from there once ${name} closed`);
  }

  // the time the page left behind, and the first one shown after the reload: read in the page, or a slow machine counts too
  const left = await seconds();
  await page.addInitScript(() => {
    const kept = Object.keys(sessionStorage).find((k) => k.startsWith("kuedro.session."));
    window.timeKept = JSON.parse(sessionStorage.getItem(kept) ?? "null")?.challenge?.time / 1000;
    new MutationObserver((_, watcher) => {
      const el = document.getElementById("timer");
      if (!el?.textContent || el.classList.contains("hidden")) return;
      window.timeFound = el.textContent.match(/\d+/g).reduce((sum, n) => sum * 60 + Number(n), 0);
      watcher.disconnect();
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await page.reload();
  const { kept, found } = await (await page.waitForFunction(() => window.timeFound != null && { kept: window.timeKept, found: window.timeFound }, null, { timeout: 15000 })).jsonValue();
  check(kept >= left && Math.abs(found - Math.floor(kept)) <= 1, `timer: found again after a reload (${left} s, kept at ${kept.toFixed(1)} s, then ${found} s)`);

  await solveWithHints(page);
  check(await page.isVisible("#solved"), "timer: the figure is finished");
  check((await page.isVisible("#timer")) && (await still()), "timer: stopped at the end, the time still shown");
  const end = await seconds();
  await page.click("#againSame");
  await page.waitForFunction((t) => !document.getElementById("timer").textContent.endsWith(t), (await page.textContent("#timer")).slice(2), { timeout: 5000 }).catch(() => {});
  check((await seconds()) < end, "timer: the same challenge again starts from 0");
  await page.evaluate(() => window.kuedroTest.restart());
  await page.waitForSelector("#timer.hidden", { state: "attached" });
  check(true, "timer: gone when the challenge ends");
  await ctx.close();
});
