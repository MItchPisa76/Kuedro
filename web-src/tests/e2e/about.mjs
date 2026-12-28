import { check, devices, open, section } from "./harness.mjs";

section("about", "Il logo e la finestra About", async () => {
  // simple game on a phone (there the figure menu covers the logo until it is closed)
  let { ctx, page } = await open({ ...devices["Pixel 5"] }, "simple");
  check((await page.$$("img[src*=mitch_logo]")).length === (await page.$$("#about img[src*=mitch_logo]")).length, "about: the MItch logo is not on the stage");
  await page.tap("#goalClose");
  await page.tap("#aboutBtn");
  check(await page.isVisible("#about") && (await page.textContent("#aboutText")).includes("Giorgio Giorgi"), "about: the logo opens it");
  const loaded = await page.$$eval("#about img", (is) => Promise.all(is.map((i) => i.decode().then(() => i.naturalWidth > 0, () => false))));
  check(loaded.length === 2 && loaded.every(Boolean), "about: the Kuedro and MItch logos are drawn in it");
  check((await page.textContent("#aboutVersion")) === (await page.textContent("#version")), "about: it says the version");
  const box = await page.locator("#about").boundingBox(), size = page.viewportSize();
  check(box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height, "about: it fits on a phone");
  await page.tap("#aboutClose");
  check(!(await page.isVisible("#about")), "about: ✕ closes it");
  await ctx.close();

  // desktop: from the settings; the keys do not reach the game
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.click("#goalClose");
  await (await page.$$("#tray .card"))[5].click();
  const board = () => page.evaluate(() => window.kuedroTest.onBoard());
  const before = await board();
  await page.click("#aboutBtn");
  await page.keyboard.press("ArrowRight");
  check((await board()) === before, "about: the arrows do not move the piece under it");
  await page.keyboard.press("Escape");
  check(!(await page.isVisible("#about")) && (await page.isVisible("#controls")), "about: Esc closes only it, the piece stays selected");
  await page.click("#settingsBtn");
  await page.click("#aboutSettings");
  check(await page.isVisible("#about"), "about: «About» in the settings opens it");
  await page.mouse.click(5, 400);
  check(!(await page.isVisible("#about")) && (await page.isVisible("#settingsPanel")), "about: a click outside closes it, the settings stay");
  await ctx.close();
});
