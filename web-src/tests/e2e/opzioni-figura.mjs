import { DB, FIGURES, PROFILES, allGoals, browser, check, goalsJson, rowOf, section, trackErrors, url } from "./harness.mjs";
import { encodeFigure } from "../../js/figures.js";
import { fakeDb, fakeFigures } from "../fake-db.mjs";

section("opzioni-figura", "le opzioni fisse di una figura (goalsNT.opts): valgono quando la si gioca, si scelgono con 📌 in admin", async () => {
  const cube = goalsJson.find((g) => g.name === "Cube4x4x4"), code = encodeFigure(cube.cells);
  const nt = { goals: [rowOf("Il mio cubo", cube.cells, 7, '{"print":"top","hints":0,"color":"#ff0000","nope":1}').row], solutions: [] };
  const list = [{ code, title: "Il mio cubo", goal: { opts: { print: "top", hints: 0, color: "#ff0000" } } }];
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await ctx.route(DB, fakeDb(allGoals, { nt }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  await ctx.route(FIGURES, fakeFigures(list));
  const page = await ctx.newPage();
  trackErrors(page);
  const start = async (query) => {
    await page.goto(url + "?shadows=0&" + query);
    await page.waitForFunction(() => window.kuedroTest && !/non ha ancora/.test(document.getElementById("adLevel").textContent), null, { timeout: 15000 });
    if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
  };
  const now = () => page.evaluate(() => window.kuedroTest.settings());
  const pin = (k) => page.click(`.setrow[data-set="${k}"] .admin__pin`);
  const saved = async (want, text) => {
    for (let i = 0; i < 60 && JSON.stringify(list[0].goal.opts) !== want; i++) await page.waitForTimeout(100);
    check(JSON.stringify(list[0].goal.opts) === want, `options: ${text} (${JSON.stringify(list[0].goal.opts)})`);
  };
  // the player: they hold, cannot be changed, and do not end up among the player's own settings
  await start("advanced=1&goal=Cube4x4x4&bg=");
  let s = await now();
  check(s.hints === 0 && s.print === "top", `options: the figure's own hold (${s.hints}, ${s.print})`);
  check(await page.$eval('.setrow[data-set="hints"]', (e) => e.inert && e.classList.contains("setrow--fixed")), "options: the player cannot change them");
  check(!(await page.$(".admin__pin")), "options: no 📌 for the player");
  await page.click("#settingsBtn");
  await page.click("#setHelp");
  const own = await page.evaluate(() => JSON.parse(localStorage.getItem("kuedro.settings")));
  check(own.help === false && !("print" in own) && !("hints" in own), `options: not saved with the player's (${JSON.stringify(own)})`);
  await page.click("#setReset");
  s = await now();
  check(s.hints === 0 && s.help === true, "options: they stay after «Ripristina»");
  await start("advanced=1&goal=Square8x8");
  s = await now();
  check(s.hints === 2 && s.print === "", `options: another figure has the general ones (${s.hints}, ${s.print})`);
  // the admin: 📌 fixes a setting for the figure open, a fixed one changes there alone
  await start("admin=1&goal=Cube4x4x4");
  if (!(await page.isVisible("#adLevel"))) await page.click("#settingsBtn");
  check((await page.textContent("#adLevel")) === "«Il mio cubo»: 3 opzioni fisse", `options: the admin is told how many (${await page.textContent("#adLevel")})`);
  check(!(await page.$('.setrow[data-set="sources"] .admin__pin')), "options: the menu's settings are not of one figure");
  await pin("emptyCells");
  const kept = (await now()).emptyCells;
  await saved(JSON.stringify({ print: "top", hints: 0, color: "#ff0000", emptyCells: kept }), "📌 fixes one");
  await page.click('#setHints [data-level="1"]');
  await saved(JSON.stringify({ print: "top", hints: 1, color: "#ff0000", emptyCells: kept }), "a fixed one changed is saved");
  const profiles = await page.evaluate(() => localStorage.getItem("kuedro.profiles") ?? "");
  check(!/"print":"top"|ff0000/.test(profiles), `options: the profile does not take them (${profiles})`);
  await pin("print");
  await saved(JSON.stringify({ hints: 1, color: "#ff0000", emptyCells: kept }), "📌 again takes it off");
  check((await now()).print === "", "options: off, the general one is back");
  await start("admin=1&goal=Square8x8");
  if (!(await page.isVisible("#adLevel"))) await page.click("#settingsBtn");
  check(/«Quadrato 8×8» non è in goalsNT/.test(await page.textContent("#adLevel")), "options: a figure not in goalsNT must be saved first");
  await pin("hints");
  check(/non è in goalsNT/.test(await page.textContent("#adStatus")), "options: 📌 says so");
  await ctx.close();
});
