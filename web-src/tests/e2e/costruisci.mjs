import { DB, FIGURES, PROFILES, WEBTS, allGoals, browser, check, current, section, trackErrors, url } from "./harness.mjs";
import { fakeDb, fakeFigures } from "../fake-db.mjs";
import { encodeFigure } from "../../js/figures.js";

section("costruisci", "build.html: una figura nuova cubo per cubo, salvata, giocata e aperta da un link", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const onServer = [], down = {}, solutions = {}, searches = {};
  await ctx.route(DB, fakeDb(allGoals, { made: { list: onServer, solutions } }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  await ctx.route(FIGURES, fakeFigures(onServer, down, solutions, searches));
  const page = await ctx.newPage();
  trackErrors(page);
  const build = url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/"); // as published: next to /web and /webTS
  const ready = () => page.waitForFunction(() => window.kuedroBuild && document.querySelectorAll("#startFrom option").length > 2, null, { timeout: 15000 });
  const count = () => page.textContent("#count");
  const click = async (p, options) => { await page.mouse.click(p.x, p.y, options); };
  const face = (c, d) => page.evaluate(([c, d]) => window.kuedroBuild.faceAt(c, d), [c, d]);
  const checked = (state) => page.waitForFunction((s) => window.kuedroBuild.check() === s, state, { timeout: 60000 }).then(() => true, () => false);
  await page.goto(build);
  await ready();
  check((await count()) === "0 / 64" && (await page.isDisabled("#save")) && (await page.isDisabled("#play")), "build: starts from the empty floor, nothing to save yet");

  // cubes: on the floor, on top and on the side of another; a drag turns the view and adds none
  await click(await page.evaluate(() => window.kuedroBuild.floorAt(6, 6)));
  await click(await face([6, 0, 6], [0, 1, 0]));
  await click(await face([6, 0, 6], [0, 0, 1]));
  const cells = await page.evaluate(() => window.kuedroBuild.cells().map(String).sort());
  check(cells.join(" ") === "6,0,6 6,0,7 6,1,6", `build: a tap on the floor, on the top and on the side of a cube adds one there (${cells.join(" ")})`);
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(380, 320, { steps: 4 });
  await page.waitForTimeout(200); // at rest when let go: no inertia
  await page.mouse.up();
  check((await count()) === "3 / 64", "build: dragging turns the view, no cube added");
  await page.click("#reset");
  await click(await face([6, 1, 6], [0, 1, 0]), { button: "right" });
  check((await count()) === "2 / 64", "build: the right button removes a cube");
  await page.click("#modeRemove");
  await click(await face([6, 0, 7], [0, 1, 0]));
  check((await count()) === "1 / 64", "build: «Togli» removes the cube touched");
  await page.keyboard.press("Control+z");
  await page.click("#undo");
  check((await count()) === "3 / 64", "build: Ctrl+Z and «Annulla» bring them back");
  await page.reload();
  await ready();
  check((await count()) === "3 / 64", "build: what was being built is there after a reload");

  // a whole figure: a 65th cube is refused, shapes that cannot be made are told
  await page.selectOption("#startFrom", "Cube4x4x4");
  check((await count()) === "64 / 64" && (await checked("found")) && (await page.isEnabled("#save")), "build: starting from the game's cube, its solution is found");
  await click(await face([7, 3, 7], [0, 1, 0]));
  check((await count()) === "64 / 64" && /già 64/.test(await page.textContent("#status")), "build: no more than 64 cubes");
  await page.evaluate(() => {
    const l = [[11, 0, 11]];
    for (let x = 0; x < 9; x++) for (let z = 0; z < 7; z++) l.push([x, 0, z]);
    window.kuedroBuild.load(l);
  });
  check((await checked("parts")) && (await page.isDisabled("#level")) && (await page.isDisabled("#save")) && (await page.isDisabled("#play")), "build: a cube on its own: impossible, not saved");
  check((await page.isDisabled("#solve")) && /non ha soluzioni/.test(await page.textContent("#solutions")), "build: and no solutions to look for, it says why");

  // a slab 8 x 2 x 4: checked, saved with a name, in the list, then played
  await page.evaluate(() => {
    const l = [];
    for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 4; z++) l.push([x, y, z]);
    window.kuedroBuild.load(l);
  });
  check(await checked("found"), "build: a new figure of 64 cubes has a solution");
  await page.fill("#title", "Mattone <b>");
  await page.click("#save");
  check((await page.textContent("#mine")).includes("Mattone <b>") && (await page.isVisible("#delete")), "build: saved among «Le mie figure»");
  const told = (text) => page.waitForFunction((t) => document.getElementById("status").textContent.includes(t), text, { timeout: 5000 }).then(() => true, () => false);
  check((await told("anche sul server")) && onServer.length === 1 && onServer[0].title === "Mattone <b>" && Object.keys(onServer[0].solution).length === 13, "build: «Salva» sends it to the server too, with its solution");
  // its level, on the server
  const level = (v) => page.waitForFunction((v) => document.getElementById("level").value === v && !document.getElementById("level").disabled, v, { timeout: 5000 }).then(() => true, () => false);
  check(await level("7"), "build: once it is on the server its level shows");
  await page.fill("#level", "12");
  await page.press("#level", "Enter");
  check((await told("Livello 12 salvato")) && onServer[0].goal.level === 12, "build: and it can be changed");
  await page.fill("#level", "-3");
  await page.press("#level", "Enter");
  check((await told("numero intero")) && (await level("12")) && onServer[0].goal.level === 12, "build: not to something that is no level");
  await page.fill("#author", "Anna");
  await page.press("#author", "Enter");
  check((await told("Autore «Anna» salvato")) && onServer[0].goal.author === "Anna" && (await level("12")), "build: its author too");
  // it is the figure being changed: with other cubes it keeps its name, and «Salva» would change it
  const title = () => page.inputValue("#title"), brick = await page.evaluate(() => window.kuedroBuild.cells());
  await click(await face([7, 1, 7], [0, 1, 0]), { button: "right" });
  check((await title()) === "Mattone <b>" && (await page.isDisabled("#level")), `build: with other cubes the figure chosen keeps its name (${await title()})`);
  await page.click("#undo");
  check((await title()) === "Mattone <b>" && (await level("12")), "build: and with the same ones it is as it was saved");
  await page.evaluate(() => {
    const l = [];
    for (let x = 0; x < 16; x++) for (let z = 0; z < 4; z++) l.push([x, 0, z]);
    window.kuedroBuild.load(l);
  });
  const strip = await page.evaluate(() => window.kuedroBuild.code()), onServerNow = () => onServer.find((f) => f.code === strip)?.title;
  await page.click("#solve");
  await page.waitForFunction(() => document.getElementById("solve").textContent === "Ferma");
  for (let i = 0; i < 50 && !onServerNow(); i++) await page.waitForTimeout(100);
  check(/^Figura \d+$/.test(onServerNow()) && (await title()) === onServerNow() && onServer.some((f) => f.title === "Mattone <b>"), `build: «Trova le soluzioni» saves it by a name of its own (${onServerNow()})`);
  await page.click("#solve");
  await page.waitForFunction(() => document.getElementById("solve").textContent !== "Ferma"); // its last request has gone: below the server forgets the figure
  await page.fill("#title", "Mattone <b>");
  await page.click("#save");
  check((await told("anche sul server")) && onServer.find((f) => f.code === strip + ".2")?.title === "Mattone <b> (2)" && (await title()) === "Mattone <b> (2)" && /^Figura/.test(onServerNow()), `build: by another name it is a clone, and the name of another figure is not taken (${onServer.map((f) => f.title)})`);
  check(/stessa forma di «Figura/.test(await page.textContent("#status")) && /Questa forma c'è già: «Figura/.test(await page.textContent("#saveNote")), `build: and the page tells that the shape was there (${await page.textContent("#status")})`);
  await page.click("#delete");
  onServer.splice(onServer.findIndex((f) => f.code === strip + ".2"), 1);
  await page.click(`#mine button:text-is("${onServerNow()}")`);
  onServer.find((f) => f.code === strip).title = "Striscia"; // as if another player had named it
  await page.click("#save");
  check((await told("si chiama «Striscia»")) && (await title()) === "Striscia" && (await page.textContent("#mine")).includes("Striscia"), "build: the page shows the name the server has for it");
  await page.click("#delete");
  onServer.splice(onServer.findIndex((f) => f.code === strip), 1);
  await page.evaluate((l) => window.kuedroBuild.load(l), brick);
  check((await title()) === "Mattone <b>", "build: a figure opened again has its own name");
  await page.click("#play");
  await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  const link = page.url();
  check((await page.textContent("#goalName")) === "Mattone <b>" && /goal=mia-8x2x4-/.test(link), `build: «Gioca» opens the game on the new figure (${link.split("?")[1]})`);
  await page.click("#goalBtn");
  // the server's copy of the same figure comes later, and stays hidden
  await page.waitForFunction(() => document.querySelectorAll("#goalGrid .card").length > 8, null, { timeout: 10000 });
  const shown = await page.$$eval("#goalGrid .card", (l) => l.filter((e) => e.offsetParent).length);
  check(shown === 8, `build: the menu lists it with the 7 figures (${shown})`);
  await page.click("#chStart");
  await page.waitForFunction(() => !document.getElementById("pvPlay").disabled, null, { timeout: 30000 });
  await page.click("#pvPlay");
  check(await page.isVisible("#tray .card--placed"), "build: a challenge on the solution found");

  // the link alone, in a browser that has never seen the figure
  const other = await browser.newContext({ viewport: { width: 1000, height: 720 } });
  await other.route(DB, fakeDb(allGoals, { made: { list: onServer, solutions } }));
  await other.route(FIGURES, fakeFigures(onServer, {}, solutions, searches));
  const guest = await other.newPage();
  trackErrors(guest);
  await guest.goto(link);
  await guest.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check((await guest.textContent("#goalName")) === "Mattone <b>", "build: the link opens the figure in another browser");
  await guest.click("#goalBtn");
  await guest.click("#chStart");
  check(await guest.waitForFunction(() => !document.getElementById("pvPlay").disabled, null, { timeout: 60000 }).then(() => true, () => false), "build: there too a solution is found for the challenge");
  // the server's figures in the menu of someone who made none
  await guest.goto(url + "?advanced=1");
  const shared = await guest.waitForSelector("#goalGrid .card:nth-child(8)", { timeout: 15000 }).catch(() => null);
  check(!!shared && /dei giocatori/.test(await shared.textContent()) && /Mattone <b>/.test(await shared.textContent()), "build: the server's figure in the menu of another player");
  await shared.click();
  await guest.waitForURL(/goal=mia-/, { timeout: 15000 });
  await guest.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check((await guest.textContent("#goalName")) === "Mattone <b>", "build: and it can be played, with its name");
  // one of the game's own figures, kept on the server too: once in the menu, and its link opens the game's own
  const horns = allGoals.find((g) => g.name === "RockHorns"), hornsCode = encodeFigure(horns.cells);
  onServer.unshift({ title: "Rock n' Roll", code: hornsCode, solution: horns.solution });
  await guest.goto(url + "?advanced=1&goal=mia-" + hornsCode);
  await guest.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check((await guest.textContent("#goalName")) === "Rock n' Roll", "build: the link of a figure the game already has opens the game's own");
  await guest.click("#goalBtn");
  await guest.waitForFunction(() => [...document.querySelectorAll("#goalGrid .card")].some((c) => c.textContent.includes("Mattone")), null, { timeout: 15000 });
  const names = await guest.$$eval("#goalGrid .card__label", (l) => l.filter((e) => e.offsetParent).map((e) => e.textContent));
  check(names.filter((n) => n === "Rock n' Roll").length === 1, `build: a figure of the game kept on the server is in the menu once (${names})`);
  onServer.shift();
  await other.close();

  // «Trova le soluzioni»: every one of them to the server, for a new figure only
  await page.goto(build);
  await ready();
  const solved = (text, p = page) => p.waitForFunction((t) => document.getElementById("solutions").textContent.includes(t), text, { timeout: 60000 }).then(() => true, () => false);
  await page.selectOption("#startFrom", "Cube4x4x4");
  check((await page.isEnabled("#solve")) && (await solved("Il database del gioco ne ha già")), "build: the solutions of the game's figures can be looked for too");
  await page.click("#solve");
  check((await page.textContent("#solve")) === "Ferma" && (await page.inputValue("#title")) === "Cubo 4×4×4", "build: and the figure keeps the game's name");
  await page.click("#solve");
  await page.click("#delete");
  // a figure of the game saved by the name of another one, here and on the server: it goes back to its own
  const squareCode = encodeFigure(allGoals.find((g) => g.name === "Square8x8").cells), wrong = { title: "Stella", code: squareCode, solution: null };
  onServer.unshift(wrong);
  await page.evaluate((f) => {
    localStorage.setItem("kuedro.figures", JSON.stringify([...JSON.parse(localStorage.getItem("kuedro.figures") || "[]"), { ...f, sent: true }]));
    localStorage.setItem("kuedro.build.draft", JSON.stringify({ code: f.code, title: f.title, typed: false }));
  }, wrong);
  await page.reload();
  await ready();
  check((await title()) === "Quadrato 8×8", `build: a figure of the game has the game's name, not the one it was saved by (${await title()})`);
  await page.selectOption("#startFrom", "Square8x8");
  await page.click("#save");
  const mine = async () => (await page.textContent("#mine")).includes("Quadrato 8×8") && !(await page.textContent("#mine")).includes("Stella");
  check((await told("«Quadrato 8×8» salvata")) && (await told("anche sul server")) && (await title()) === "Quadrato 8×8" && wrong.title === "Quadrato 8×8" && (await mine()), `build: and «Salva» puts it right on the server too (${await page.textContent("#status")})`);
  await page.click("#delete");
  onServer.splice(onServer.indexOf(wrong), 1);
  await page.selectOption("#startFrom", "RockHorns");
  const said = (text) => page.waitForFunction((t) => document.getElementById("searchDone").textContent.includes(t), text, { timeout: 30000 }).then(() => true, () => false);
  await page.click("#solve");
  check((await solved("Trovate tutte: 162 soluzioni sul server, più 94 con il jolly in una forma che non ha.")) && solutions[hornsCode]?.size === 256, `build: «Trova le soluzioni» finds all the 162 and sends them, the 94 with another shape of the jolly apart (${await page.textContent("#solutions")}; ${solutions[hornsCode]?.size})`);
  check(onServer.some((f) => f.code === hornsCode && f.title === "Rock n' Roll") && (await page.isDisabled("#solve")), "build: the figure went to the server too, with its name; nothing else to look for");
  check((await page.textContent("#searchDone")) === "✓ Pronto: ricerca completata, soluzioni controllate" || (await said("✓ Pronto")), `build: after the last check of the server it is ready (${await page.textContent("#searchDone")})`);
  down.wrong = true;
  await page.reload();
  await ready();
  check((await said("Ricerca da rifare")) && (await page.textContent("#solve")) === "Rifai la ricerca" && (await page.isEnabled("#solve")), "build: when the last check finds some missing, the search is to be done again");
  delete down.wrong;
  searches[hornsCode].asked = false;
  await page.click("#solve");
  check((await said("In riflessione")) && /ricontrolla/.test(await page.textContent("#searchDone")), "build: meanwhile the server is thinking it over");
  check(await said("✓ Pronto"), "build: then it is ready again");
  const lines = (text, p = page) => p.waitForFunction((t) => document.getElementById("statsLines").textContent.includes(t), text, { timeout: 30000 }).then(() => true, () => false);
  const horn = searches[hornsCode];
  check((await lines("Soluzioni davvero diverse: 91.")) && (await lines("in 142 il jolly ha la forma di un altro pezzo")) && horn.stats.found === 162 && horn.stats.ms > 0,
    `build: the statistics tell the solutions really different (${await page.textContent("#statsLines")})`);
  // «Azzera soluzioni»: asked twice, then the search starts from the beginning
  await page.click("#clear");
  check((await lines("Per forma del jolly: N 60, P 58, P3D1 13, W 12, I 6, L 6, Z 4, V 2, W3D1 1.")) && (await lines("che il jolly non ha: Y 68, F 22, T 2, E3D2 2.")), "build: and how many for each shape of the jolly");
  check((await page.textContent("#clear")).startsWith("Sicuro?") && solutions[hornsCode].size === 256, "build: «Azzera soluzioni» asks again before doing it");
  await page.click("#clear");
  await page.waitForFunction(() => /^Tolte 256 soluzioni/.test(document.getElementById("status").textContent), null, { timeout: 10000 }).catch(() => {});
  check(!solutions[hornsCode] && !searches[hornsCode] && (await page.isHidden("#clear")) && (await page.isEnabled("#solve")) && (await page.isHidden("#stats")), `build: then the solutions are gone and can be looked for again (${await page.textContent("#status")})`);
  down.outdated = true;
  await page.click("#solve");
  check((await solved("Il server va aggiornato")) && !searches[hornsCode] && (await page.isEnabled("#solve")), "build: a server that would mix the shapes of the jolly gets nothing, it says to update it");
  delete down.outdated;
  // more than the server keeps: the search goes to the end all the same, the others are counted
  down.room = 100;
  await page.fill("#collect", "20");
  const sent = [], note = (r) => { if (r.method() === "POST" && /\/figures\/solutions$/.test(r.url())) sent.push(r.postDataJSON().solutions.length); };
  page.on("request", note);
  await page.click("#solve");
  check((await solved("Trovate tutte: 162 soluzioni (sul server le prime 100)")) && solutions[hornsCode].size === 100, `build: past the most the server keeps, the search goes to the end (${await page.textContent("#solutions")})`);
  page.off("request", note);
  check(sent.every((n) => n <= 20) && sent.filter((n) => n === 20).length > 5, `build: the solutions are sent as many at a time as asked, the last ones at the end (${sent})`);
  check(await said("ricerca completata"), "build: and it is told as complete");
  check(await lines("Soluzioni davvero diverse: 91."), "build: the statistics count also the ones not kept");
  delete down.room;
  delete searches[hornsCode];
  await page.reload();
  await ready();
  check(await page.waitForFunction(() => /da rifare con il metodo nuovo/.test(document.getElementById("searchDone").textContent), null, { timeout: 10000 }).then(() => true, () => false) && (await page.isEnabled("#solve")), "build: searched in the way of before: to be done again, the solutions stay");
  await page.click("#delete");
  // a figure with a great many: the pieces tried are shown, the search is stopped and gone on with in another browser
  await page.goto(build + new URL(link).search);
  await ready();
  const many = new URL(link).searchParams.get("goal").slice(4);
  /** «Trova una soluzione»: how many solutions with a shape the jolly has are on the server after it. */
  const one = async () => {
    await page.click("#solveOne");
    await solved("Si può riprendere da qui"); // the text of the search before went away with the click
    return solutions[many].size - (Number(/più (\d+) con/.exec(await page.textContent("#solutions"))?.[1]) || 0);
  };
  const firstOne = await one();
  check(firstOne <= 2 && (await page.textContent("#solve")) === "Riprendi la ricerca", `build: «Trova una soluzione» stops at the first, and it is on the server (${await page.textContent("#solutions")})`);
  check(/La soluzione trovata/.test(await page.textContent("#looking")), "build: and it is shown in the place of the cubes");
  check((await one()) === firstOne + 1, `build: pressed again, it finds another (${await page.textContent("#solutions")})`);
  await page.click("#showCubes");
  check(!(await page.isVisible("#looking")) && (await page.textContent("#solveOne")) === "Trova una soluzione", "build: then the cubes are back");
  await page.check("#watch");
  await page.click("#solve");
  const pieces = await page.waitForFunction(() => document.querySelectorAll("#looking .tries span").length > 5, null, { timeout: 30000 }).then(() => true, () => false);
  check(pieces && /Pezzi messi: \d+ di 13 · [\d.]+ prove/.test(await page.textContent("#looking")), `build: «Mostra la ricerca» shows the pieces placed and the tries (${await page.textContent("#looking")})`);
  check(/Fissi in questo range:[A-Z].*Cambiano:[A-Z]/.test(await page.textContent("#looking")), "build: the pieces of the range are told from the ones that change");
  /** How many times the pieces shown change in 2 seconds. */
  const changes = () => page.evaluate(() => new Promise((done) => {
    let n = 0;
    const eye = new MutationObserver(() => n++);
    eye.observe(document.querySelector("#looking .tries"), { childList: true });
    setTimeout(() => { eye.disconnect(); done(n); }, 2000);
  }));
  await page.selectOption("#watchEvery", "100");
  await page.waitForTimeout(1500); // what a worker is doing ends in the old way
  const often = await changes();
  await page.selectOption("#watchEvery", "5000");
  await page.waitForTimeout(1500);
  const seldom = await changes();
  check(often > 4 && seldom <= 1, `build: the picture changes as often as chosen (in 2 s: ${often} times, then ${seldom})`);
  await page.mouse.click(550, 300);
  check((await count()) === "64 / 64" && (await page.textContent("#solve")) === "Ferma", "build: a tap on the pieces tried changes nothing");
  await page.uncheck("#watch");
  check(!(await page.isVisible("#looking")), "build: without it the cubes are back");
  const code = new URL(link).searchParams.get("goal").slice(4), partsOf = () => searches[code].parts;
  check(await page.waitForFunction(() => /Qui: [\d.]+ prove/.test(document.getElementById("solutions").textContent), null, { timeout: 15000 }).then(() => true, () => false), "build: the work done here shows while it goes on");
  check((await solved("esplorato")) && /Range di combinazioni: \d+ finiti, \d+ in corso, \d+ da fare/.test(await page.textContent("#solutions")), `build: how much was explored, and the ranges (${await page.textContent("#solutions")})`);
  check(/^Ricerca non completata \(esplorato /.test(await page.textContent("#searchDone")), `build: it says the search is not complete (${await page.textContent("#searchDone")})`);
  const second = await browser.newContext({ viewport: { width: 1000, height: 720 } });
  await second.route(DB, fakeDb(allGoals, { made: { list: onServer, solutions } }));
  await second.route(FIGURES, fakeFigures(onServer, {}, solutions, searches));
  const mate = await second.newPage();
  trackErrors(mate);
  await mate.goto(build + new URL(link).search);
  check(await mate.waitForFunction(() => document.getElementById("solve").textContent === "Riprendi la ricerca", null, { timeout: 30000 }).then(() => true, () => false), "build: another computer finds the search already begun");
  await mate.click("#solve");
  check(await solved("2 postazioni"), "build: two computers at the same search");
  await page.click("#solve");
  check((await solved("Si può riprendere")) && (await page.textContent("#solve")) === "Riprendi la ricerca", "build: «Ferma» ends the search here");
  const done = partsOf().reduce((n, p) => n + p.nodes, 0);
  check(await mate.waitForFunction(() => !/postazioni/.test(document.getElementById("solutions").textContent), null, { timeout: 30000 }).then(() => true, () => false), "build: the other one goes on alone");
  await mate.click("#solve");
  await solved("Si può riprendere", mate);
  check(partsOf().reduce((n, p) => n + p.nodes, 0) > done && partsOf().every((p) => p.done || !p.worker) && solutions[code].size > 100, `build: the work of both is on the server, no part left taken (${solutions[code].size} solutions)`);
  await second.close();
  await page.selectOption("#startFrom", "empty");
  check((await solved("ora sono 0")) && (await page.isDisabled("#solve")), "build: another figure, another search; without 64 cubes it says why not");

  // taken off the list: the cubes stay
  await page.goto(build + new URL(link).search);
  await ready();
  await page.click("#delete");
  check((await count()) === "64 / 64" && !(await page.isVisible("#mine")) && !(await page.isVisible("#delete")), "build: «Elimina» takes it off the list, the cubes stay");

  // the server not answering: kept here, sent the next time the page opens
  down.now = true;
  const errors = current.getStore().errors, before = errors.length;
  await page.fill("#title", "Senza server");
  onServer.length = 0;
  await page.click("#save");
  check((await told("solo in questo browser")) && (await page.textContent("#mine")).includes("Senza server"), "build: without the server it is kept in the browser");
  down.now = false;
  await page.waitForTimeout(100);
  errors.splice(before); // the browser logs the request that failed on purpose
  await page.reload();
  await ready();
  for (let i = 0; i < 300 && !onServer.length; i++) await page.waitForTimeout(100); // sent after the page has started: slow on a busy computer
  check(onServer[0]?.title === "Senza server", `build: and sent when the page opens again (${onServer.map((f) => f.title).join() || "nothing sent"})`);
  await ctx.close();
});

section("seleziona", "build.html: la figura scelta si cambia, con un altro nome è un clone, quelle del gioco non cambiano", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const shape = (x, y, z) => Array.from({ length: x * y * z }, (_, i) => [i % x, Math.floor(i / (x * z)), Math.floor(i / x) % z]);
  const slab = shape(8, 2, 4), tower = shape(4, 4, 4).map(([x, y, z]) => [y < 2 ? x : x + 1, y, z]), slabCode = encodeFigure(slab), towerCode = encodeFigure(tower);
  const onServer = [{ title: "Mattone", code: slabCode, solution: null, goal: { id: 3, level: 9, author: "Anna", created: 0, opts: {} } }];
  const solutions = { [slabCode]: new Set(["X".repeat(64)]) }, searches = {}, down = {};
  await ctx.route(DB, fakeDb(allGoals, { made: { list: onServer, solutions } }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  await ctx.route(FIGURES, fakeFigures(onServer, down, solutions, searches));
  const page = await ctx.newPage();
  trackErrors(page);
  await page.goto(url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/"));
  const listed = (name) => page.waitForFunction((n) => [...document.querySelectorAll("#startFrom option")].some((o) => o.textContent.includes(n)), name, { timeout: 15000 }).then(() => true, () => false);
  const told = (text) => page.waitForFunction((t) => document.getElementById("status").textContent.includes(t), text, { timeout: 10000 }).then(() => true, () => false);
  const note = () => page.textContent("#saveNote"), title = () => page.inputValue("#title"), titles = () => onServer.map((f) => f.title).sort().join();
  /** Other cubes for the figure on the page. */
  const reshape = async (cells) => {
    await page.evaluate((l) => window.kuedroBuild.reshape(l), cells);
    await page.waitForFunction(() => window.kuedroBuild.check() !== "searching", null, { timeout: 60000 });
  };
  await listed("Mattone");
  check((await page.textContent("#startFrom option")) === "Seleziona…", "seleziona: the list says «Seleziona…»");
  await page.selectOption("#startFrom", "mia-" + slabCode);
  check((await title()) === "Mattone" && (await note()) === "", "seleziona: the figure chosen is there, by its name");

  // another name, the same cubes: a clone, and it is told before and after
  await page.fill("#title", "Gemello");
  check(/Questa forma c'è già: «Mattone»\. Sarà un clone.*«Mattone» resta com'è/.test(await note()), `seleziona: before saving it warns that the shape is there (${await note()})`);
  await page.click("#save");
  check((await told("anche sul server")) && /stessa forma di «Mattone»/.test(await page.textContent("#status")) && titles() === "Gemello,Mattone" && onServer.some((f) => f.code === slabCode + ".2"), `seleziona: another name makes a clone (${titles()})`);
  check(await listed("Gemello"), "seleziona: it is in the list at once");

  // other cubes, the same name: the clone changes, its twin stays
  await reshape(tower);
  check(/cambia la forma di «Gemello»/.test(await note()), `seleziona: it says that the figure will change (${await note()})`);
  await page.click("#save");
  check((await told("anche sul server")) && titles() === "Gemello,Mattone" && onServer.find((f) => f.title === "Gemello").code === towerCode && solutions[slabCode]?.size === 1, `seleziona: saved by its name it is the same figure with the new shape (${titles()})`);

  // the last one with a shape takes its solutions away: asked twice
  await page.selectOption("#startFrom", "mia-" + slabCode);
  searches[slabCode] = { extra: 0, stats: null, parts: [{ part: 0, prefix: "1", at: null, share: 0, weight: 1, nodes: 0, done: false, worker: "" }] };
  await page.selectOption("#startFrom", "empty");
  await page.selectOption("#startFrom", "mia-" + slabCode);
  await page.waitForFunction(() => /1 soluzione/.test(document.getElementById("solutions").textContent), null, { timeout: 15000 }).catch(() => {});
  await reshape(shape(16, 1, 4));
  await page.click("#save");
  check((await told("Premi di nuovo per confermare")) && onServer.some((f) => f.code === slabCode), `seleziona: before its solutions go away it asks (${await page.textContent("#status")})`);
  await page.click("#save");
  check((await told("anche sul server")) && !solutions[slabCode] && onServer.find((f) => f.title === "Mattone").goal.level === 9 && onServer.length === 2, "seleziona: then it changes, and keeps its level");

  // one of the game: a copy
  await page.selectOption("#startFrom", "Cube4x4x4");
  await reshape(shape(2, 8, 4));
  check(/figura del gioco e resta com'è/.test(await note()), `seleziona: a figure of the game stays, it says (${await note()})`);
  await page.click("#save");
  check((await told("è una copia")) && (await title()) === "Cubo 4×4×4 (2)" && onServer.some((f) => f.title === "Cubo 4×4×4 (2)"), `seleziona: a copy is made (${await title()})`);

  // the clone in the game: by its own name, beside the other
  await page.fill("#title", "Copia della copia");
  await page.click("#save");
  await told("anche sul server");
  await page.click("#play");
  await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check((await page.textContent("#goalName")) === "Copia della copia" && /goal=mia-2x8x4-[\w-]+\.2/.test(page.url()), `seleziona: a clone is played by its own name (${page.url().split("?")[1]})`);
  await page.click("#goalBtn");
  await page.waitForFunction(() => document.querySelectorAll("#goalGrid .card").length > 9, null, { timeout: 10000 }).catch(() => {});
  const names = await page.$$eval("#goalGrid .card__label", (l) => l.filter((e) => e.offsetParent).map((e) => e.textContent));
  check(names.includes("Copia della copia") && names.includes("Cubo 4×4×4 (2)"), `seleziona: both are in the menu (${names})`);
  await ctx.close();
});

section("pannelli", "build.html: «Figura» e «Soluzioni» ai lati della figura senza coprirla, uno alla volta sul telefono", async () => {
  const cube = allGoals.find((g) => g.name === "Cube4x4x4");
  for (const [name, width, height, phone] of [["desktop", 1280, 720, false], ["phone sideways", 844, 390, false], ["phone", 390, 844, true]]) {
    const ctx = await browser.newContext({ viewport: { width, height } });
    await ctx.route(DB, fakeDb(allGoals));
    const page = await ctx.newPage();
    trackErrors(page);
    await page.goto(url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/"));
    await page.waitForFunction(() => window.kuedroBuild, null, { timeout: 15000 });
    await page.evaluate((l) => window.kuedroBuild.load(l), cube.cells);
    // the panels in sight, those over the picture, and the corners of the figure out of it
    const look = () => page.evaluate(() => {
      const view = document.getElementById("view").getBoundingClientRect();
      const boxes = [...document.querySelectorAll(".panel")].filter((e) => e.offsetParent).map((e) => ({ id: e.id, r: e.getBoundingClientRect() }));
      const over = boxes.filter(({ r }) => r.left < view.right - 1 && r.right > view.left + 1 && r.top < view.bottom - 1 && r.bottom > view.top + 1);
      const b = window.kuedroBuild, all = b.cells(), ends = [0, 1, 2].map((i) => [Math.min(...all.map((c) => c[i])), Math.max(...all.map((c) => c[i]))]);
      const out = all.filter((c) => c.every((v, i) => ends[i].includes(v))).map((c) => b.faceAt(c, [0, 1, 0])).filter((p) => p.x < view.left || p.x > view.right || p.y < view.top || p.y > view.bottom);
      return { panels: boxes.map((p) => p.id).join(), over: over.map((p) => p.id).join(), out: out.length, height: Math.round(view.height), wide: document.documentElement.scrollWidth <= innerWidth };
    });
    const first = await look(), clear = (l) => !l.over && !l.out && l.wide;
    check(clear(first) && first.panels === (phone ? "controls,figurePanel" : "controls,figurePanel,solutionsPanel"), `panels, ${name}: none over the figure (${JSON.stringify(first)})`);
    check((await page.isVisible("#panelTabs")) === phone, `panels, ${name}: the two buttons only where the page is narrow`);
    if (phone) {
      await page.click('[data-tab="solutionsPanel"]');
      const other = await look();
      check(clear(other) && other.panels === "controls,solutionsPanel" && await page.isVisible("#solve"), `panels, ${name}: «Soluzioni» in the place of «Figura» (${JSON.stringify(other)})`);
      await page.click('[data-tab="solutionsPanel"]');
      const none = await look();
      check(clear(none) && none.panels === "controls" && none.height > first.height, `panels, ${name}: a second tap leaves the page to the figure (${JSON.stringify(none)})`);
    }
    await ctx.close();
  }
});
