import { DB, FIGURES, check, goalsJson, open, section, solveWithHints, url } from "./harness.mjs";
import { fakeDb, fakeFigures } from "../fake-db.mjs";
import { encodeFigure } from "../../js/figures.js";

section("sfida", "Sfida / «Soluzione da giocare»: dialogo, pezzi già messi, jolly, conteggio dal database", async () => {
  let ctx, page;
  // a figure of the game itself: its solutions come with it, the database is never asked
  {
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 } }));
    const asked = [];
    await page.route(DB, fakeDb(goalsJson, { log: asked }));
    await page.goto(url + "?advanced=1&goal=RockHorns&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await page.click("#goalBtn");
    await page.click("#chStart");
    await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return p.open && !p.busy && p.solution; }, null, { timeout: 10000 });
    const total = await page.textContent("#pvTotal"), info = await page.textContent("#pvInfo");
    check(total === "di 162" && !/database/i.test(info) && !asked.some((q) => q.includes("RockHorns")), `challenge: the rock horns with their 162 solutions, no database (${total}; ${info})`);
    check((await page.textContent("#pvSource")) === "Soluzioni esistenti: 162 · origine dati: file del gioco" && await page.isHidden("#pvSearch"), `challenge: the number and its origin, the file (${await page.textContent("#pvSource")})`);
    // the same figure on the server: its solutions there win over the file's
    const code = encodeFigure(goalsJson.find((g) => g.name === "RockHorns").cells);
    const text = await page.evaluate(() => Object.keys(window.kuedroTest.preview().solution).length);
    check(text === 13, "challenge: the file's solution is whole");
    const { decodeFigure } = await import("../../js/figures.js"), horns = goalsJson.find((g) => g.name === "RockHorns");
    const at = new Map(horns.cells.map((c, i) => [c.join(), i]));
    const kept = horns.layouts.slice(0, 5).map((l) => decodeFigure(code).map((c) => l[at.get(c.join())]).join(""));
    const first = { [code]: new Set(kept) };
    await page.unroute(DB);
    await page.route(DB, fakeDb(goalsJson, { log: asked, made: { list: [{ code, title: "Rock" }], solutions: first } }));
    await page.unroute(FIGURES);
    await page.route(FIGURES, fakeFigures([{ code, title: "Rock" }], {}, first, { [code]: { parts: [{ part: 0, share: 1, done: true, nodes: 9, worker: "" }, { part: 1, share: 0, done: false, nodes: 0, worker: "" }] } }));
    await page.goto(url + "?admin=1&goal=RockHorns&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await page.click("#chStart");
    await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return !p.busy && p.source === "db" && p.solution; }, null, { timeout: 10000 });
    check((await page.textContent("#pvSource")) === "Soluzioni esistenti: 5 · origine dati: database" && (await page.textContent("#pvTotal")) === "di 5 nel database", `challenge: a figure of the file that is in the database too: the database's (${await page.textContent("#pvSource")})`);
    await page.waitForFunction(() => /non completata \(esplorato 50%\)/.test(document.getElementById("pvSearch").textContent), null, { timeout: 10000 });
    check(true, "challenge: ?admin=1 tells whether the search is complete");
    await page.goto(url + "?goal=RockHorns&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await page.click("#chStart");
    await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return !p.busy && p.solution; }, null, { timeout: 10000 });
    check(await page.isHidden("#pvSearch"), "challenge: the simple game does not, unless its setting is on");
    await page.goto(url + "?goal=RockHorns&shadows=0&searchDone=1");
    await page.waitForSelector("#tray .card", { state: "attached" });
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
    await page.click("#chStart");
    check(await page.waitForFunction(() => /non completata/.test(document.getElementById("pvSearch").textContent), null, { timeout: 10000 }).then(() => true, () => false), "challenge: with the setting searchDone it does");
    await page.click("#pvPlay");
    check(!(await page.isVisible("#previewPanel")), "challenge: the rock horns' solution is played");
    await ctx.close();
  }
  // A challenge: the dialog shows the database's solution to play, its number and the pieces laid; the jolly kept to its form
  {
    ({ ctx, page } = await open({ viewport: { width: 1000, height: 760 }, hasTouch: true }));
    // a database of 4 solutions of the cube: the saved one turned by quarter turns around the vertical
    const cubeGoal = goalsJson.find((g) => g.name === "Cube4x4x4");
    const turn = (c) => [3 - c[2], c[1], c[0]];
    const four = [cubeGoal.solution];
    for (let k = 1; k < 4; k++) four.push(Object.fromEntries(Object.entries(four[k - 1]).map(([n, cs]) => [n, cs.map(turn)])));
    const asked = [];
    await page.route(DB, fakeDb([{ ...cubeGoal, stored: four }], { log: asked }));
    // the same solution whatever the order of the pieces and of their cells
    const same = (a, b) => !!a && !!b && Object.keys(a).length === Object.keys(b).length
      && Object.entries(a).every(([n, cs]) => b[n] && cs.map(String).sort().join("|") === b[n].map(String).sort().join("|"));
    await page.goto(url + "?advanced=1&goal=Cube4x4x4&shadows=0");
    await page.waitForSelector("#tray .card", { state: "attached" });
    await page.click("#goalBtn");
    check((await page.textContent("#chInfo")).includes("database"), "challenge: offered in the figures menu, on the database's solutions");
    await page.click("#chStart");
    const ready = () => page.waitForFunction(() => window.kuedroTest.preview().open && !window.kuedroTest.preview().busy && window.kuedroTest.preview().solution, null, { timeout: 10000 });
    await ready();
    let pv = await page.evaluate(() => window.kuedroTest.preview());
    check(pv.source === "db" && pv.total === 4 && (await page.textContent("#pvTotal")).includes("di 4"), `challenge: the dialog counts the database's solutions (${pv.total})`);
    check((await page.textContent("#pvSource")) === "Soluzioni esistenti: 4 · origine dati: database", "challenge: the database's number, not the file's 676.602");
    // the solution chosen by its number
    await page.fill("#pvIndex", "3");
    await page.press("#pvIndex", "Enter");
    await page.waitForFunction(() => window.kuedroTest.preview().index === 2 && !window.kuedroTest.preview().busy, null, { timeout: 10000 });
    pv = await page.evaluate(() => window.kuedroTest.preview());
    check(same(pv.solution, four[2]) && asked.includes("SELECT * FROM solutions WHERE goal='Cube4x4x4' LIMIT 2,1"), "challenge: solution n. 3 asked to the database and shown");
    await page.click("#pvNext");
    await page.waitForFunction(() => window.kuedroTest.preview().index === 3 && !window.kuedroTest.preview().busy, null, { timeout: 10000 });
    check((await page.inputValue("#pvIndex")) === "4", "challenge: ▶ goes to the next solution");
    while (+(await page.textContent("#pvCount")) > 10) await page.click("#pvLess");
    while (+(await page.textContent("#pvCount")) < 10) await page.click("#pvMore");
    let laid = (await page.evaluate(() => window.kuedroTest.preview().laid));
    check(laid.length === 10 && !laid.includes("Jolly") && (await page.textContent("#pvInfo")).includes("Da trovare"), `challenge: 10 pieces laid in the preview, 3 to find (${laid.join(",")})`);
    {
      const jf = await page.evaluate(() => window.kuedroTest.preview().jollyForm);
      const info = await page.textContent("#pvJollyInfo");
      check(jf != null && (await page.isVisible("#pvJollyCard")) && info.includes(`(${jf + 1} di 16)`), `challenge: the dialog shows the jolly form of the solution (${info})`);
      for (let i = 0; i < 3; i++) await page.click("#pvMore");
      for (let k = 0; k < 4; k++) {
        await page.click("#pvLess");
        const l = await page.evaluate(() => window.kuedroTest.preview().laid);
        if (l.includes("Jolly")) check(false, `challenge: the jolly laid with only ${l.length} pieces`);
        await page.click("#pvShuffle");
        await page.click("#pvMore");
      }
      check(+(await page.textContent("#pvCount")) === 13 && (await page.textContent("#pvInfo")).includes("Tutti i 13")
        && (await page.evaluate(() => window.kuedroTest.preview().laid)).includes("Jolly"), "challenge: up to all 13 pieces laid, the jolly last");
      for (let i = 0; i < 3; i++) await page.click("#pvLess");
      laid = await page.evaluate(() => window.kuedroTest.preview().laid); // shuffled above
    }
    if (!(await page.evaluate(() => document.getElementById("pvJolly").classList.contains("btn--on")))) await page.click("#pvJolly");
    await page.click("#pvPlay");
    await page.waitForFunction(() => window.kuedroTest.challenge().on, null, { timeout: 10000 });
    const ch = await page.evaluate(() => window.kuedroTest.challenge());
    const progress = (await page.textContent("#progress")).trim();
    const onBoard = await page.evaluate(() => ["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O", "Jolly"].filter((n) => window.kuedroTest.piece(n).onBoard).sort());
    check(progress.startsWith("10 / 13") && (await page.isHidden("#previewPanel")) && same(ch.solution, four[3]) && JSON.stringify(onBoard) === JSON.stringify(laid),
      `challenge: the solution of the dialog with the pieces it showed laid (${progress})`);
    check(JSON.stringify(await page.evaluate(() => window.kuedroTest.locked())) === JSON.stringify(laid), "challenge: the pieces laid are locked");
    check((await page.evaluate(() => window.kuedroTest.flying())) > 0, "challenge: the pieces laid fly to their places");
    // the flight takes about 55 frames however slow they are (a frame counts 50 ms at most): on a busy
    // machine, 3 sections at a time without a graphics card, that can be more than 15 s
    await page.waitForFunction(() => window.kuedroTest.flying() === 0, null, { timeout: 60000 });
    check(true, "challenge: the flight ends with every piece in place");
    {
      // a locked piece cannot be taken: neither from the board nor from its card
      const name = laid[0];
      const at = await page.evaluate((n) => window.kuedroTest.screen(n), name);
      const under = await page.evaluate(([x, y]) => window.kuedroTest.at(x, y), [at.x, at.y]);
      check(under !== name, `challenge: a locked piece is not picked on the board (${name}, found ${under})`);
      const before = await page.evaluate((n) => window.kuedroTest.piece(n), name);
      const idx = ["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O", "Jolly"].indexOf(name);
      await (await page.$$("#tray .card"))[idx].click();
      check(await page.isHidden("#controls") && (await page.textContent("#toast")).includes("fisso")
        && JSON.stringify(await page.evaluate((n) => window.kuedroTest.piece(n), name)) === JSON.stringify(before), "challenge: its card says it is fixed and leaves it");
    }
    check(ch.where.includes("n. 4 di 4 del database"), `challenge: told which solution of the database (${ch.where})`);
    check(Array.isArray(ch.allowed) && ch.allowed.length === 1 && ch.allowed[0] === ch.jollyForm, `challenge: the jolly keeps only the form of the solution (${JSON.stringify(ch.allowed)})`);
    await page.waitForFunction(() => /Soluzioni nel database: 1$/.test(document.getElementById("solCount").textContent), null, { timeout: 10000 });
    check(asked.some((q) => q.startsWith("SELECT COUNT(*) AS n FROM solutions WHERE goal='Cube4x4x4' AND hash_")), "challenge: the database counts the solutions with the pieces laid: 1");
    const prepared = () => page.waitForFunction(() => window.kuedroTest.next(), null, { timeout: 10000 }).then((h) => h.jsonValue());
    const { solution: ready1, source } = await prepared();
    check(source === "db" && !same(ready1, four[3]) && four.some((s) => same(s, ready1)), "next game: another solution of the database is ready while this one is played");
    await solveWithHints(page);
    check(await page.isVisible("#solved"), "challenge: solved with the hints");
    {
      // finished: again with the same pieces laid, with some fewer, or from the empty figure
      const text = async (id) => (await page.textContent(id)).trim();
      const locked = () => page.evaluate(() => window.kuedroTest.locked());
      check((await page.isVisible("#againAsk")) && (await text("#againSame")) === "Con gli stessi 10 pezzi" && (await text("#againFewer")) === "Altra soluzione, 1 pezzo in meno"
        && (await text("#again")) === "Da vuoto", "again: «Risolto!» asks how to start again");
      const where = () => page.evaluate((names) => JSON.stringify(names.map((n) => window.kuedroTest.piece(n))), laid);
      const before = await where();
      await page.click("#againSame");
      check((await page.isHidden("#solved")) && (await text("#progress")).startsWith("10 / 13") && JSON.stringify(await locked()) === JSON.stringify(laid) && (await where()) === before,
        "again: the same pieces laid in the same places, locked");
      await page.reload();
      await page.waitForFunction(() => window.kuedroTest?.start().length === 10, null, { timeout: 15000 });
      await solveWithHints(page);
      check((await text("#againSame")) === "Con gli stessi 10 pezzi", "again: the start is remembered after a reload");
      const { solution: other } = await prepared();
      check((await text("#againFewer")) === "Altra soluzione, 1 pezzo in meno", "next game: one piece fewer is offered");
      await page.click("#againMore");
      await page.click("#againMore");
      check((await text("#againFewer")) === "Altra soluzione, 3 pezzi in meno", "again: − and + choose how many fewer");
      await page.click("#againFewer");
      const left = await locked();
      check(left.length === 7 && left.every((n) => laid.includes(n)) && (await text("#progress")).startsWith("7 / 13") && (await page.evaluate(() => window.kuedroTest.challenge().on)),
        `next game: 3 pieces fewer (${left.join(",")})`);
      check(!same(other, four[3]) && same((await page.evaluate(() => window.kuedroTest.challenge())).solution, other), "next game: on the solution prepared, not the one just played");
      await prepared();
      await solveWithHints(page);
      check((await text("#againSame")) === "Con gli stessi 7 pezzi" && (await text("#againFewer")) === "Altra soluzione, 1 pezzo in meno", "again: the next time it starts from the 7 pieces, one fewer offered");
      await page.click("#again");
      check((await text("#progress")).startsWith("0") && !(await locked()).length && !(await page.evaluate(() => window.kuedroTest.challenge().on)), "again: «Da vuoto» empties the figure and ends the challenge");
    }
    await page.click("#goalBtn");
    await page.click("#chStart");
    await ready();
    // solution n. 2, never the saved one (n. 1): its count, kept by the page, would hide «non raggiungibile» below
    await page.fill("#pvIndex", "2");
    await page.press("#pvIndex", "Enter");
    await page.waitForFunction(() => window.kuedroTest.preview().index === 1 && !window.kuedroTest.preview().busy, null, { timeout: 10000 });
    await page.click("#pvPlay"); // a challenge going on, for the jolly option
    await page.click("#goalBtn");
    await page.click("#chStart");
    await page.click("#pvJolly");
    check((await page.evaluate(() => window.kuedroTest.challenge().allowed)) === null, "challenge: the jolly option off gives back every form");
    await page.click("#pvClose");
    await page.evaluate(() => window.kuedroTest.restart());
    check(!(await page.evaluate(() => window.kuedroTest.challenge().on)), "challenge: a new game ends it");
    // the server answering nothing of use: the solution saved with the game
    await page.unroute(DB);
    await page.route(DB, (route) => route.fulfill({ status: 200, contentType: "text/plain", headers: { "Access-Control-Allow-Origin": "*" }, body: "not now" }));
    await page.click("#goalBtn");
    await page.click("#chStart");
    await page.click("#pvRandom"); // the solution shown came from the database before: another one asked
    await page.waitForFunction(() => window.kuedroTest.preview().source === "saved" && !window.kuedroTest.preview().busy, null, { timeout: 15000 });
    check((await page.textContent("#pvInfo")).includes("non raggiungibile"), "challenge: with no database the dialog says so");
    check(/^Soluzioni esistenti: 4 · origine dati: cache \(letta dal database il /.test(await page.textContent("#pvSource")), `challenge: with no database the number of its last answer (${await page.textContent("#pvSource")})`);
    await page.click("#pvPlay");
    await page.waitForFunction(() => window.kuedroTest.challenge().on, null, { timeout: 15000 });
    const ch3 = await page.evaluate(() => window.kuedroTest.challenge());
    check(ch3.where.includes("salvata") && JSON.stringify(ch3.solution) === JSON.stringify(cubeGoal.solution), `challenge: with no database, the saved solution (${ch3.where})`);
    await page.waitForFunction(() => /non raggiungibile/.test(document.getElementById("solCount").textContent), null, { timeout: 15000 });
    check(true, "challenge: with no database the count says so: " + (await page.textContent("#solCount")));
    await ctx.close();
  }
});
