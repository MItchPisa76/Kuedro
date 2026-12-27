import { DB, FIGURES, PROFILES, WEBTS, allGoals, browser, check, current, section, trackErrors, url } from "./harness.mjs";
import { encodeFigure } from "../../js/figures.js";
import { fakeDb, fakeFigures } from "../fake-db.mjs";

section("tag", "I tag delle figure: build.html li crea, li dà e li toglie; ⚙ sceglie quali figure sono nel menu, anche in tab", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const cube = allGoals.find((g) => g.name === "Cube4x4x4");
  const slab = [];
  for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 4; z++) slab.push([x, y, z]);
  const slabCode = encodeFigure(slab), cubeCode = encodeFigure(cube.cells);
  const onServer = [], down = {}, book = { tags: ["Origin", "Custom"], figures: {} };
  await ctx.route(DB, fakeDb(allGoals, { made: { list: onServer } }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  await ctx.route(FIGURES, fakeFigures(onServer, down, {}, {}, book));
  const page = await ctx.newPage();
  trackErrors(page);
  page.on("dialog", (d) => d.accept());
  const said = (text) => page.waitForFunction((t) => document.getElementById("status").textContent.includes(t), text, { timeout: 5000 }).then(() => true, () => false);
  const given = () => page.$$eval("#tags .chip.sel", (l) => l.map((e) => e.textContent).join());
  const until = (f, arg) => page.waitForFunction(f, arg, { timeout: 10000 }).then(() => true, () => false);
  const chip = (tag) => page.click(`#tags .chip:text-is("${tag}")`);
  const openBuild = async () => {
    await page.goto(url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/"));
    await until(() => window.kuedroBuild && document.querySelectorAll("#startFrom option").length > 2 && !document.getElementById("tagAdd").disabled);
  };
  await openBuild();
  check((await page.isDisabled("#tags .chip")) && (await given()) === "", "tags: without a whole figure there is nothing to give a tag to");
  await page.selectOption("#startFrom", "Cube4x4x4");
  check((await given()) === "Origin", "tags: a figure of the Unity database is «Origin»");
  await page.selectOption("#startFrom", "RockHorns");
  check((await given()) === "Custom", "tags: one of ours is «Custom»");
  // a new tag, given at once to the figure being made, which is kept
  await page.evaluate((l) => window.kuedroBuild.load(l), slab);
  await until(() => window.kuedroBuild.check() === "found");
  check((await given()) === "Custom", "tags: and so is a new figure");
  await page.fill("#title", "Mattone");
  await page.fill("#tagName", "Facili");
  await page.click("#tagAdd");
  check((await said("«Facili» dato alla figura")) && (await given()) === "Custom,Facili" && book.figures[slabCode]?.join() === "Custom,Facili", `tags: «Crea tag» makes it and gives it to the figure (${await given()})`);
  check(onServer[0]?.title === "Mattone", "tags: the figure is saved with it");
  await chip("Custom");
  check((await said("«Custom» tolto")) && (await given()) === "Facili", "tags: a tap takes a tag off the figure");
  await page.selectOption("#startFrom", "Cube4x4x4");
  await chip("Origin");
  await until(() => window.kuedroBuild.check() === "found"); // the check of the figure does not wipe the message
  check((await said("almeno un tag")) && (await given()) === "Origin", "tags: a figure keeps at least one");
  await chip("Facili");
  check((await said("«Facili» dato")) && book.figures[cubeCode]?.join() === "Origin,Facili", "tags: the game's figures take tags too");

  // the menu of the game
  const shown = () => page.$$eval("#goalGrid .card", (l) => l.filter((e) => e.offsetParent).map((e) => e.querySelector(".card__label").textContent));
  const openGame = async (query) => {
    await page.goto(url + "?" + query);
    await until(() => window.kuedroTest);
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await until(() => document.querySelectorAll("#goalGrid .card").length === 8);
  };
  await openGame("goal=Cube4x4x4&fresh");
  check((await shown()).length === 8 && !(await page.isVisible("#goalTabs")), "tags: at first the menu is as before, every figure and no tabs");
  await openGame("admin=1&goal=Cube4x4x4&fresh");
  await page.click("#settingsBtn");
  await until(() => document.querySelectorAll("#setTags button").length === 3);
  check((await page.$$eval("#setTags .btn--on", (l) => l.map((e) => e.textContent).join())) === "Origin,Custom,Facili", "tags: the admin has every tag, all on");
  await page.click('#setTags button:text-is("Custom")');
  await page.click("#settingsClose");
  await page.click("#goalBtn");
  let names = await shown();
  check(names.length === 7 && names.includes("Mattone") && !names.includes("Rock n' Roll"), `tags: without «Custom» its figures leave the menu, but for those with another tag (${names})`);
  await openGame("goal=Cube4x4x4&fresh");
  check(await until(() => [...document.querySelectorAll("#goalGrid .card")].filter((e) => e.offsetParent).length === 7), "tags: the simple game follows the admin");
  await openGame("admin=1&goal=Cube4x4x4&fresh");
  await page.click("#settingsBtn");
  await page.click("#setTagTabs");
  await page.click("#settingsClose");
  await page.click("#goalBtn");
  const tabs = () => page.$$eval("#goalTabs button", (l) => l.map((e) => e.textContent + (e.getAttribute("aria-selected") === "true" ? "*" : "")).join());
  check((await tabs()) === "Origin*,Facili" && (await shown()).length === 6, `tags: in tabs, open on that of the figure being played (${await tabs()})`);
  await page.click('#goalTabs button:text-is("Facili")');
  names = await shown();
  check((await tabs()) === "Origin,Facili*" && names.length === 2 && names.includes("Mattone"), `tags: a tab shows its figures alone (${names})`);
  // excluded: gone from the menu whatever other tags it has, in the profile alone; the game starts from a figure that is there
  await openGame("admin=1&goal=Cube4x4x4&fresh");
  await page.click("#settingsBtn");
  await page.click("#setTagTabs");
  await page.click('#setTagsOut button:text-is("Facili")');
  await page.click("#settingsClose");
  await page.click("#goalBtn");
  names = await shown();
  check(names.length === 5 && !names.includes("Mattone") && !names.includes("Cubo 4×4×4"), `tags: the figures with an excluded tag are not in the menu (${names})`);
  check(await page.isEnabled("#chStart"), "tags: the figure the address asks for can still be played");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("kuedro.profiles")).semplice.settings);
  check(saved.tagsOut === "Facili" && saved.tagsOff === "Custom", `tags: the profile keeps what it shows and what it excludes (${JSON.stringify(saved)})`);
  await openGame("fresh");
  check((await shown()).length === 5 && !/Cubo/.test(await page.textContent("#goalName")) && (await page.isEnabled("#chStart")), `tags: the simple game follows, and starts from a figure of the menu (${await page.textContent("#goalName")})`);
  await openGame("fresh&tagsOut=Origin,Custom,Facili");
  check((await shown()).length === 0 && (await page.isVisible("#goalNone")) && (await page.isDisabled("#chStart")), "tags: with every figure excluded it says so, and no challenge");
  await openGame("admin=1&goal=Cube4x4x4&fresh");
  await page.click("#settingsBtn");
  await page.click('#setTagsOut button:text-is("Facili")');
  await page.click("#setTagTabs");
  await page.click("#settingsClose");
  // no server: the last tags it gave
  down.now = true;
  const errors = current.getStore().errors, before = errors.length;
  await openGame("goal=Cube4x4x4&fresh&title=x").catch(() => {});
  check((await tabs()) === "Origin,Facili*", `tags: without the server the last ones known (${await tabs()})`);
  down.now = false;
  await page.waitForTimeout(100);
  errors.splice(before); // the browser logs the requests that failed on purpose
  // thrown away: off every figure, which goes back to its first tag
  await openBuild();
  await page.selectOption("#startFrom", "Cube4x4x4");
  await page.click("#tags .tag__away");
  check((await said("«Facili» eliminato")) && (await given()) === "Origin" && !Object.keys(book.figures).includes(slabCode), "tags: a tag thrown away leaves every figure");
  await ctx.close();
});
