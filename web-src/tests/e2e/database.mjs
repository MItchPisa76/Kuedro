import { DB, browser, check, section, trackErrors, url } from "./harness.mjs";
import { sampleDatabase, serverAnswer } from "../sqlite-server.mjs";

section("database", "db.html: stato del server, tabelle, colonne e righe a pagine", async () => {
  const VERSION = "https://kuedro.myqnapcloud.com:3004/version", headers = { "Access-Control-Allow-Origin": "*" };
  const db = sampleDatabase(130), server = { up: true, updated: true, database: true }, asked = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.route(VERSION, (r) => !server.up ? r.abort() : server.updated
    ? r.fulfill({ headers, json: { version: "1.0.0", commit: "abc1234", date: "2026-12-25T10:00:00+01:00", started: "2026-12-25T12:00:00Z", node: "22.0.0" } })
    : r.fulfill({ status: 404, headers, body: "Cannot GET /version" }));
  await ctx.route(DB, (r) => {
    if (!server.up) return r.abort();
    if (!server.database) return r.fulfill({ status: 500, headers, body: "SQLITE_CORRUPT" });
    const sql = Buffer.from(r.request().postDataJSON().query, "base64").toString();
    asked.push(sql);
    return r.fulfill({ headers, json: serverAnswer(db, sql) });
  });
  const page = await ctx.newPage();
  trackErrors(page);
  const at = url.replace(/index\.html$/, "db/"); // as published: next to /web
  const range = (text) => page.waitForFunction((t) => document.getElementById("range").textContent === t, text, { timeout: 10000 }).then(() => true, () => false);
  const firstCell = () => page.textContent("#grid tbody tr:first-child td");
  await page.goto(at + "?table=solutions");
  check(await range("1–50 di 130"), "database: the first 50 rows of the table in the address, with how many there are: " + (await page.textContent("#range")));
  check(/^Connesso/.test(await page.textContent("#state")) && /1\.0\.0 · commit abc1234/.test(await page.textContent("#program")) && /^3\.\d+/.test(await page.textContent("#sqlite")),
    `database: connected, version of the program and of SQLite (${await page.textContent("#program")}; ${await page.textContent("#sqlite")})`);
  await page.waitForFunction(() => !/conto/.test(document.getElementById("tables").textContent));
  const names = await page.$$eval("#tables button b", (l) => l.map((b) => b.textContent));
  check(names.join() === "figures,pairs,solutions,titles", "database: the tables and the views: " + names);
  check((await page.$$eval("#columns th", (l) => l.map((x) => x.textContent))).join() === "goal,hash_X", "database: the columns of the table");
  await page.click("#next");
  check((await range("51–100 di 130")) && (await firstCell()) === "goal 51", "database: the next page");
  await page.click("#next");
  check((await range("101–130 di 130")) && (await page.isDisabled("#next")), "database: the end of the table");
  await page.click("#prev");
  check((await range("51–100 di 130")) && (await firstCell()) === "goal 51", "database: back by a page");
  await page.click("#last");
  check((await range("81–130 di 130")) && (await firstCell()) === "goal 81", "database: the last rows, in order");
  await page.fill("#jumpTo", "61");
  await page.press("#jumpTo", "Enter");
  check((await range("61–110 di 130")) && (await firstCell()) === "goal 61", "database: straight to a row");
  await page.reload();
  check((await range("61–110 di 130")) && (await firstCell()) === "goal 61", "database: a reload stays there");
  const filter = async (column, text) => { await page.fill(`#grid input[name="${column}"]`, text); await page.press(`#grid input[name="${column}"]`, "Enter"); };
  await filter("goal", "goal 1");
  check((await range("1–42 di 42 con i filtri")) && (await firstCell()) === "goal 1", "database: a filter on a column keeps the rows with that text, and counts them: " + (await page.textContent("#range")));
  await filter("hash_X", "1 21");
  check((await range("1–1 di 1 con i filtri")) && (await firstCell()) === "goal 121", "database: two filters together; in a hash the numbers are cells");
  await page.reload();
  check((await range("1–1 di 1 con i filtri")) && (await page.inputValue('#grid input[name="hash_X"]')) === "1 21", "database: the filters are in the address");
  await filter("goal", "boh");
  await page.waitForFunction(() => /Nessuna riga/.test(document.getElementById("rowsNote").textContent));
  check((await page.$$("#grid tbody tr")).length === 0 && (await page.isVisible('#grid input[name="goal"]')), "database: no rows for the filters, that stay to be changed");
  await page.click("#noFilters");
  check((await range("1–50 di 130")) && (await page.inputValue('#grid input[name="goal"]')) === "" && !page.url().includes("filter"), "database: «Togli tutti i filtri» gives all the rows back");
  await filter("goal", "goal 1");
  await page.click("#tables button:has-text('figures')");
  check(await range("1–2 di 2"), "database: another table, without those filters");
  check((await page.textContent("#grid tbody")).includes("Città 🤘 <b>") && (await page.$$("#grid tbody .null")).length === 1, "database: accents, emoji, markup and NULL show as they are");
  check(asked.every((sql) => sql.startsWith("SELECT ")), "database: only SELECTs are asked");
  await ctx.close();

  // a server not updated, a database that fails, a server that is off and comes back (errors in the console are expected)
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx2.route(VERSION, (r) => server.up ? r.fulfill({ status: 404, headers, body: "" }) : r.abort());
  await ctx2.route(DB, (r) => !server.up ? r.abort() : server.database
    ? r.fulfill({ headers, json: serverAnswer(db, Buffer.from(r.request().postDataJSON().query, "base64").toString()) }) : r.fulfill({ status: 500, headers, body: "" }));
  const phone = await ctx2.newPage();
  const state = (re) => phone.waitForFunction((s) => new RegExp(s).test(document.getElementById("state").textContent), re, { timeout: 10000 }).then(() => true, () => false);
  server.up = false;
  await phone.goto(at);
  check((await state("non risponde")) && (await phone.isVisible("#help")) && !(await phone.isVisible("#content")), "database: a server that is off is told");
  server.up = true;
  server.database = false;
  await phone.click("#again");
  check(await state("il database no"), "database: a database that does not answer is told");
  server.database = true;
  await phone.click("#again");
  check((await state("^Connesso")) && /Riavvia il Docker/.test(await phone.textContent("#program")), "database: a server not updated says so, and the rest works");
  await phone.waitForSelector("#grid tbody tr");
  check(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "database: on a phone the page is not wider than the screen");
  await ctx2.close();
});
