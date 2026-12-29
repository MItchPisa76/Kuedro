import { DB, WEBTS, browser, check, section, trackErrors, url } from "./harness.mjs";
import { searchDatabase, serverAnswer } from "../sqlite-server.mjs";

section("grafici", "stats.html: i grafici di una ricerca, postazioni, percorso, indirizzo", async () => {
  const db = searchDatabase(), ctx = await browser.newContext({ viewport: { width: 390, height: 800 } }), asked = [];
  await ctx.route(DB, (r) => {
    const sql = Buffer.from(r.request().postDataJSON().query, "base64").toString();
    asked.push(sql);
    return r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: serverAnswer(db, sql) });
  });
  const page = await ctx.newPage();
  trackErrors(page);
  await page.goto(url.replace(/index\.html$/, WEBTS ? "statsTS/" : "stats/") + "?goal=" + encodeURIComponent("Città"));
  await page.waitForSelector("#path .bar", { timeout: 10000 });
  check((await page.textContent("#stationsTitle")) === "Ci hanno lavorato 3 postazioni" && (await page.$$("#stations .station")).length === 3, "charts: how many stations worked on the search, a bar each");
  check((await page.$$("#path .bar")).length === 20 && /30 tratti esplorati non ne hanno/.test(await page.textContent("#pathNote")) && (await page.isHidden("#pathKey")), "charts: the solutions are in the first 40% of the way: " + (await page.textContent("#pathNote")));
  check(/primo 20%/.test(await page.textContent("#growNote")), "charts: where half of them are");
  const counted = () => page.$$eval("#doublesCount dd", (l) => l.map((x) => x.textContent).join(" "));
  check((await counted()) === "4.000 − 1.000 3.000 − 1.500 1.500" && (await page.$$("#doubles .square")).length === 3, "charts: the doubles and the turned ones taken from the solutions found, with an example: " + (await counted()));
  await page.waitForSelector("#originalsTable tbody tr");
  const original = () => page.$$eval("#tiles div", (l) => l.find((x) => /database originale/.test(x.textContent)).textContent);
  check(/1\.000ne mancano 3\.000: ha il 25% /.test(await original()), "charts: the solutions of the original database, matched by shape: " + (await original()));
  const rows = await page.$$eval("#originalsTable tbody tr", (l) => l.map((r) => [...r.children].map((c) => c.textContent).join("|")));
  check(rows.length === 2 && /^Quadrato 8×8\|1\.000\|4\.000\|/.test(rows[0]) && rows[1] === "Triangolo|1|–|ricerca mai fatta", "charts: every figure of the original database: " + rows.join(" / "));
  const beside = () => page.textContent("#figureNote");
  await page.waitForFunction(() => document.getElementById("figureNote").textContent === "Città");
  check(await page.isHidden("#figureMissing"), "charts: the figure is drawn, also without WebGL");
  const picture = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(document.getElementById("view").toDataURL())))));
  const whole = await picture();
  await page.locator("#path").scrollIntoViewIfNeeded();
  const box = await (await page.$("#path svg")).boundingBox(), over = (share) => [box.x + 56 + (box.width - 70) * share, box.y + 100];
  await page.mouse.move(...over(0.105));
  await page.waitForFunction(() => /soluzione 1 di 100/.test(document.getElementById("figureNote").textContent));
  check(/^Al 10,\d% del percorsoPezzi fissi: [A-Z]Range 11 di 100: 100 soluzioni/.test(await beside()), "charts: the pointer on the chart shows the pieces of the combination there: " + (await beside()));
  check((await picture()) !== whole, "charts: and draws them in the figure");
  await page.mouse.click(...over(0.105));
  await page.mouse.move(5, 5);
  const first = await picture();
  await page.click("#solutionAfter");
  await page.waitForFunction(() => /soluzione 2 di 100/.test(document.getElementById("figureNote").textContent));
  check((await picture()) !== first && (await page.isEnabled("#solutionBefore")), "charts: the other solutions of the range, one after the other");
  await page.click("#solutionBefore");
  // without WebGL the pieces are drawn in another order: a few points of the edges change
  check(/soluzione 1 di 100/.test(await beside()) && (WEBTS || (await picture()) === first) && (await page.isDisabled("#solutionBefore")), "charts: and back");
  await page.mouse.click(...over(0.505));
  await page.mouse.move(5, 5);
  check(/Range 51 di 100: nessuna soluzione/.test(await beside()), "charts: a click keeps a combination: " + (await beside()));
  await page.click("#wholeFigure");
  check((await beside()) === "Città" && (await picture()) === whole && (await page.isHidden("#figureSteps")), "charts: back to the whole figure");
  // the solutions by the shape of the jolly
  await page.waitForSelector("#jollyShapes button");
  const shapes = await page.$$eval("#jollyShapes button", (l) => l.map((b) => b.textContent).join(" | ")), aside = () => page.textContent("#jollyCaption");
  check(shapes === "L3 · 75% | P1 · 25%" && /2 forme in 4 soluzioni\. Con L, P .*Non contate: 1 soluzione .*Senza forma scritta.*: 1 soluzione\./.test(await page.textContent("#jollyNote")), `charts: a bar for each shape of the jolly: ${shapes}. ${await page.textContent("#jollyNote")}`);
  const solution = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(document.getElementById("jollyView").toDataURL())))));
  check(/^Scegli una forma/.test(await page.textContent("#jollyMissing")), "charts: before a shape is chosen the box says what it is for");
  await page.click('#jollyShapes [data-shape="ML"]');
  await page.waitForFunction(() => /Soluzione 1 di 3/.test(document.getElementById("jollyCaption").textContent));
  const itsFirst = await solution();
  check((await page.isHidden("#jollyMissing")) && (await page.isDisabled("#jollyBefore")), "charts: a shape chosen shows its solutions: " + (await aside()));
  const drawn = await page.$eval("#jollyShape", (e) => e.innerHTML);
  check(drawn === (await page.$eval('#jollyShapes [data-shape="ML"]', (e) => e.querySelector("svg").outerHTML)) && (await page.$$("#jollyNever svg")).length === 14, "charts: the shape chosen is drawn beside its solution, those never used under the bars");
  await page.click("#jollyAfter");
  await page.click("#jollyAfter");
  check(/Soluzione 3 di 3/.test(await aside()) && (await solution()) !== itsFirst && (await page.isDisabled("#jollyAfter")), "charts: to the last one");
  await page.click('#jollyShapes [data-shape="MP"]');
  await page.waitForFunction(() => /forma di PSoluzione 1 di 1/.test(document.getElementById("jollyCaption").textContent));
  await page.click("#jollyWhole");
  check(/^Scegli una forma/.test(await aside()) && (await solution()) !== itsFirst && (await page.isHidden("#jollySteps")) && (await page.isHidden("#jollyShape")), "charts: another shape, then the whole figure");
  await page.focus("#path svg");
  await page.keyboard.press("ArrowRight");
  check(/^200 soluzioni/.test(await page.textContent(".tip")), "charts: the values of a column with the arrow keys: " + (await page.textContent(".tip")));
  await page.selectOption("#measure", "tries");
  check(new URL(page.url()).searchParams.get("by") === "tries", "charts: the measure of the way is in the address");
  await page.selectOption("#goal", "Onda");
  await page.waitForFunction(() => /1 postazione$/.test(document.getElementById("stationsTitle").textContent));
  check(/non finita/.test(await page.textContent("#tiles")) && new URL(page.url()).searchParams.get("goal") === "Onda", "charts: another figure, not finished");
  await page.waitForFunction(() => /Ancora nessuna soluzione/.test(document.getElementById("jollyNote").textContent));
  check(!(await page.$("#jollyShapes button")), "charts: a figure with no solutions has no shapes of the jolly");
  await page.focus("#path svg");
  await page.keyboard.press("ArrowRight");
  check(/versione vecchia/.test(await beside()), "charts: a search done the old way has no combinations to show");
  check(/non ha questa figura/.test(await original()), "charts: a figure the original database has not");
  check((await counted()) === "5 circa − 2 circa 3" && /stima/.test(await page.textContent("#doublesNote")), "charts: before the end the doubles are a guess, and the page says so");
  check((await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) && asked.every((q) => /^SELECT /.test(q)), "charts: they fit a phone, and the page only reads");
  await ctx.close();
});

section("grafici", "stats.html: perché la figura non si vede, quando non si può", async () => {
  const db = searchDatabase(), ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  let shapes = "slow", free = () => {};
  const order = [];
  await ctx.route(DB, async (r) => {
    const sql = Buffer.from(r.request().postDataJSON().query, "base64").toString();
    order.push(sql);
    if (/hashSeeds.* FROM goalsNT/.test(sql)) {
      if (shapes === "slow") await new Promise((ok) => { free = ok; });
      if (shapes === "fail") return r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, body: "SQLITE_ERROR" });
    }
    return r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: serverAnswer(db, sql) });
  });
  const page = await ctx.newPage(), site = url.replace(/index\.html$/, WEBTS ? "statsTS/" : "stats/");
  trackErrors(page);
  const missing = () => page.textContent("#figureMissing"), says = (text) => page.waitForFunction((t) => document.getElementById("figureMissing").textContent.includes(t), text, { timeout: 15000 }).then(() => true, () => false);
  await page.goto(site);
  await page.waitForSelector("#path .bar", { timeout: 10000 });
  check((await says("Chiedo la forma")) && !order.some((q) => /FROM solutions/.test(q)), "charts: while the shape is waited for it is told, and the slow count has not begun");
  shapes = "";
  free();
  await page.waitForFunction(() => !document.getElementById("figureMissing").textContent);
  await page.waitForSelector("#originalsTable tbody tr");
  check(true, "charts: then the figure is there");
  if (!WEBTS) {
    const lose = (how) => page.evaluate((h) => { const gl = document.getElementById("view").getContext("webgl2"); (window.loss ??= gl.getExtension("WEBGL_lose_context"))[h](); }, how);
    await lose("loseContext");
    check(await says("ricarica la pagina"), "charts: the browser took the 3D away: " + (await missing()));
    await lose("restoreContext");
    check(await says(""), "charts: and gave it back");
  }
  shapes = "fail";
  await page.reload();
  check(await says("riprova con «Aggiorna»"), "charts: the server does not give the shape: " + (await missing()));
  shapes = "";
  db.exec("DELETE FROM goalsNT WHERE name = 'Città'");
  await page.click("#again");
  check(await says("forse ha cambiato nome"), "charts: a figure that is no longer there: " + (await missing()));
  await ctx.close();
});
