import { DB, browser, check, section, trackErrors, url } from "./harness.mjs";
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
  await page.goto(url.replace(/index\.html$/, "stats/") + "?goal=" + encodeURIComponent("Città"));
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
  await page.focus("#path svg");
  await page.keyboard.press("ArrowRight");
  check(/^200 soluzioni/.test(await page.textContent(".tip")), "charts: the values of a column with the arrow keys: " + (await page.textContent(".tip")));
  await page.selectOption("#measure", "tries");
  check(new URL(page.url()).searchParams.get("by") === "tries", "charts: the measure of the way is in the address");
  await page.selectOption("#goal", "Onda");
  await page.waitForFunction(() => /1 postazione$/.test(document.getElementById("stationsTitle").textContent));
  check(/non finita/.test(await page.textContent("#tiles")) && new URL(page.url()).searchParams.get("goal") === "Onda", "charts: another figure, not finished");
  check(/non ha questa figura/.test(await original()), "charts: a figure the original database has not");
  check((await counted()) === "5 circa − 2 circa 3" && /stima/.test(await page.textContent("#doublesNote")), "charts: before the end the doubles are a guess, and the page says so");
  check((await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) && asked.every((q) => /^SELECT /.test(q)), "charts: they fit a phone, and the page only reads");
  await ctx.close();
});
