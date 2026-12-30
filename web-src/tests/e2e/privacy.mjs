import { check, devices, open, section, url } from "./harness.mjs";

section("privacy", "La pagina «Privacy e cookie», «Cancella i dati salvati», nessun cookie", async () => {
  const { ctx, page } = await open({ ...devices["Pixel 5"] }, "simple");
  const others = [], own = new URL(url).host;
  page.on("request", (r) => { const { host, protocol } = new URL(r.url()); if (/^http/.test(protocol) && host !== own && host !== "kuedro.myqnapcloud.com:3004") others.push(r.url()); });
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  await page.tap("#goalClose");
  check(!(await ctx.cookies()).length && !others.length, "privacy: the game sets no cookies and talks to no other site: " + others);

  await page.tap("#aboutBtn");
  await page.tap("#aboutPrivacy");
  await page.waitForSelector("#clearAsk");
  check((await page.textContent("h1")) === "Privacy e cookie" && (await page.locator("tbody tr").count()) === 5, "privacy: About opens it");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "privacy: it fits a phone");
  check(!/[{}[\]]|undefined/.test(await page.textContent("main")), "privacy: no text left to fill in");
  check(await page.$$eval("main a", (as) => as.length > 5 && as.every((a) => ["https:", "mailto:"].includes(a.protocol))), "privacy: its links");

  const kept = () => page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  await page.evaluate(() => { localStorage.setItem("altro.sito", "1"); sessionStorage.setItem("kuedro.menu", "1"); });
  check((await kept()).filter((k) => k.startsWith("kuedro.")).length > 1, "privacy: the game has kept something");
  await page.tap("#clearAsk");
  await page.tap("#clearNo");
  check((await kept()).length > 2, "privacy: «Annulla» deletes nothing");
  await page.tap("#clearAsk");
  await page.tap("#clearYes");
  check((await kept()).join() === "altro.sito" && /Fatto/.test(await page.textContent("#clear p")), "privacy: all of the game's data is deleted, the rest stays: " + (await kept()));

  await Promise.all([page.waitForEvent("load"), page.selectOption("#language", "ko")]);
  check((await page.textContent("h1")) === "개인정보 및 쿠키" && (await page.getAttribute("html", "lang")) === "ko-KR", "privacy: in another language");
  await page.click("#back");
  await page.waitForSelector("#tray .card", { state: "attached" });
  check(true, "privacy: back to the game");
  await ctx.close();
});
