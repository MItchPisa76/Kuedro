import { check, devices, open, section } from "./harness.mjs";

section("lingue", "Il menu con la bandiera, le lingue, la lingua del browser", async () => {
  // a browser in a language of the game: it opens in that one, the whole page
  let { ctx, page } = await open({ ...devices["Pixel 5"], locale: "de-DE" }, "simple");
  check((await page.textContent("#hint")) === "Tipp" && (await page.getAttribute("html", "lang")) === "de-DE", "lingue: a German browser opens it in German");
  check((await page.getAttribute("#langBtn img", "src")).endsWith("de.svg"), "lingue: the button has the flag of the language");
  await page.tap("#goalClose");
  const button = await page.locator("#langBtn").boundingBox(), width = page.viewportSize().width;
  check(button.x + button.width <= width && button.x > width * 0.8, "lingue: the flag is at the top right of a phone");
  await page.tap("#langBtn");
  const flags = await page.$$eval("#langList img", (is) => Promise.all(is.map((i) => i.decode().then(() => i.naturalWidth > 0, () => false))));
  const list = await page.locator("#langList").boundingBox();
  check(flags.length === 7 && flags.every(Boolean) && list.x >= 0 && list.x + list.width <= width, "lingue: seven languages with their flags, inside the screen");
  await page.touchscreen.tap(width / 2, 500);
  check(!(await page.isVisible("#langList")), "lingue: a tap elsewhere closes the list");
  await ctx.close();

  // one the game has not: English. The language changes with the pieces where they are, and is kept
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 }, locale: "pt-BR" }));
  const change = async (id) => {
    await page.click("#langBtn");
    await Promise.all([page.waitForEvent("load"), page.click(`#langList [data-lang=${id}]`)]);
    await page.waitForSelector("#tray .card", { state: "attached" });
  };
  check((await page.textContent("#hint")) === "Hint", "lingue: a language it has not opens in English");
  await page.click("#goalClose");
  await (await page.$$("#tray .card"))[5].click();
  const board = () => page.evaluate(() => window.kuedroTest.onBoard());
  const before = await board();
  await change("ko");
  check((await page.textContent("#hint")) === "힌트" && before && (await board()) === before, "lingue: Korean chosen, the piece stays where it was");
  await page.click("#settingsBtn");
  check((await page.textContent("#setShadows")) === "예" && (await page.textContent("#plugin-gatto h4")).includes("고양이"), "lingue: the settings and the plugins too");
  await page.click("#settingsClose");
  await change("zh");
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  check((await page.textContent("#hint")) === "提示", "lingue: the choice is kept");
  await page.click("#goalBtn");
  await page.click("#chStart");
  check((await page.textContent("#pvPlay")).includes("玩这个解"), "lingue: the solution dialog in Chinese");
  await ctx.close();

  // ?lang= wins; the list with the keyboard
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, "?lang=fr"));
  check((await page.textContent("#hint")) === "Aide", "lingue: ?lang=fr");
  await page.click("#goalClose");
  await page.focus("#langBtn");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement.dataset.lang)) === "de", "lingue: the arrows go through the list");
  await page.keyboard.press("Escape");
  check(!(await page.isVisible("#langList")), "lingue: Esc closes it");
  await change("it");
  check((await page.textContent("#hint")) === "Aiuto" && !page.url().includes("lang="), "lingue: back to Italian, the address without ?lang=");
  await ctx.close();
});
