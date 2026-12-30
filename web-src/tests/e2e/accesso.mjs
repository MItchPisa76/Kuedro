import { AUTH, DB, SHARED, WEBTS, allGoals, browser, check, section, trackErrors, url } from "./harness.mjs";
import { fakeAuth, fakeDb, fakeProfiles } from "../fake-db.mjs";
import { searchDatabase, serverAnswer } from "../sqlite-server.mjs";

// stand-ins for the scripts of Google and Facebook: a button that gives a credential, a login that gives a token
const GOOGLE = `window.google = { accounts: { id: { initialize(o) { this.o = o; }, renderButton(at) {
  const b = document.createElement("button"); b.id = "fakeGoogle"; b.textContent = "Accedi con Google"; b.onclick = () => this.o.callback({ credential: "da " + this.o.client_id }); at.append(b); } } } };`;
const FACEBOOK = `window.FB = { init(o) { this.o = o; }, login(done) { done({ authResponse: { accessToken: "da " + this.o.appId } }); } };`;

section("accesso", "il login con Google e Facebook davanti a /build, /db, /stats e ?admin=1", async () => {
  const site = url.replace(/index\.html$/, ""), server = { on: true, google: "g-1", facebook: "77", token: "t.1", admin: "io@example.com", email: "altri@example.com" };
  const stats = WEBTS ? "statsTS/" : "stats/";
  const table = {}, tables = searchDatabase(), wrote = [], asked = [], loaded = [];
  const withGoogle = async (page) => { await page.click(".gate__button--google"); await page.click("#fakeGoogle"); };
  const context = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } });
    await ctx.route(AUTH, fakeAuth(server));
    await ctx.route(DB, (r) => {
      if (!/\/(db|stats|statsTS)\//.test(r.request().frame().url())) return fakeDb(allGoals, { log: asked })(r);
      const sql = Buffer.from(r.request().postDataJSON().query, "base64").toString();
      asked.push(sql);
      return r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: serverAnswer(tables, sql) });
    });
    await ctx.route(SHARED, (r) => { if (r.request().method() === "PUT") wrote.push(r.request().headers().authorization); return fakeProfiles(table)(r); });
    await ctx.route("https://kuedro.myqnapcloud.com:3004/version", (r) => r.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { version: "1.0.0", commit: null, date: null, started: "2026-12-27T12:00:00Z", node: "22" } }));
    await ctx.route("https://accounts.google.com/gsi/client", (r) => r.fulfill({ contentType: "text/javascript", body: GOOGLE }));
    await ctx.route("https://connect.facebook.net/**", (r) => r.fulfill({ contentType: "text/javascript", headers: { "Access-Control-Allow-Origin": "*" }, body: FACEBOOK }));
    const page = await ctx.newPage();
    page.on("request", (r) => { if (/google|facebook/.test(new URL(r.url()).host)) loaded.push(r.url()); });
    trackErrors(page, /403|ERR_FAILED|Questa pagina è in/); // refused, off, and sent to another address, on purpose
    return { ctx, page };
  };
  const shut = (page) => page.waitForSelector("#gate", { timeout: 10000 }).then(() => true, () => false);
  const says = (page, text) => page.waitForFunction((t) => document.querySelector("#gate")?.textContent.includes(t), text, { timeout: 10000 }).then(() => true, () => false);
  const gone = (page) => page.waitForSelector("#gate", { state: "detached", timeout: 10000 }).then(() => true, () => false);

  let { ctx, page } = await context();
  for (const [name, at] of [["/build", WEBTS ? "buildTS/" : "build/"], ["/db", "db/"], ["/stats", stats], ["?admin=1", "index.html?admin=1"], ["/admin", WEBTS ? "adminTS/" : "admin/"]]) {
    await page.goto(site + at);
    check((await shut(page)) && (await says(page, "riservata")), `login: ${name} is shut`);
  }
  check(!asked.length && !(await page.isVisible("#adminBox")), "login: nothing is asked of the database, and no admin panel, before");
  check(await page.$eval("#gate a", (a) => !new URL(a.href).search), "login: the way back to the game");
  await page.goto(site + "index.html");
  await page.waitForSelector("#tray .card", { state: "attached" });
  check(!(await page.$("#gate")) && !(await page.isVisible(".account--game")), "login: the game is open to all, with no account shown");

  await page.goto(site + "db/");
  asked.length = 0;
  check(!loaded.length, "login: nothing of Google or Facebook is loaded before one chooses it: " + loaded);
  await withGoogle(page);
  check((await says(page, "altri@example.com non è tra")) && !asked.length, "login: an address that is not of the admins stays out, and is told");
  server.email = "io@example.com";
  await page.click("#fakeGoogle");
  check((await gone(page)) && JSON.stringify(server.given.at(-1)) === '["google",{"credential":"da g-1"}]', "login: in with Google, the page goes on by itself");
  await page.waitForFunction(() => /io@example.com/.test(document.querySelector("[data-account]").textContent));
  await page.waitForFunction(() => document.getElementById("state").textContent !== "Mi collego al server…");
  check(asked.length > 0, "login: then the page reads the database, and says who is in");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "login: it fits a phone");

  await page.goto(site + "index.html?admin=1");
  await page.waitForSelector("#tray .card", { state: "attached" });
  check(!(await page.$("#gate")), "login: once is enough for all the pages");
  check((await page.isVisible(".account--game")) && /io@example.com/.test(await page.textContent(".account--game")), "login: ?admin=1 shows who is in on the game too");
  await page.waitForFunction(() => document.querySelector("#adProfiles").options.length > 0);
  await page.evaluate(() => document.getElementById("adPublish").click());
  await page.waitForFunction(() => /nel database: vale per tutti/.test(document.getElementById("adStatus").textContent));
  check(wrote.join() === "Bearer t.1", "login: what is saved tells the server who it is: " + wrote);

  // the admin's own page, where the old address goes; the profile to open is asked as in the game
  table.scuola = { name: "scuola", settings: { hints: 0 }, color: "multi", controls: "gesti", panel: ["color"] };
  const admin = WEBTS ? "adminTS/" : "admin/", editing = (name) => page.waitForFunction((n) => document.getElementById("adEditing").textContent.includes(n), name, { timeout: 15000 }).then(() => true, () => false);
  await page.goto(site + (WEBTS ? "webTS/" : "web/") + "?admin=1&profile=scuola&goal=Cube4x4x4");
  await page.waitForURL((u) => u.pathname.endsWith("/" + admin));
  check(new URL(page.url()).search === "?profile=scuola&goal=Cube4x4x4" && (await editing("scuola")) && (await page.isVisible(".account--game")), "admin: ?admin=1 goes to /admin, with that profile open: " + page.url());
  check(await page.evaluate(() => document.querySelectorAll("#tray .card").length === 13 && [...document.images].every((i) => !i.complete || i.naturalWidth > 0)), "admin: the pieces and the pictures are there");
  await page.evaluate(() => document.getElementById("adLink").click());
  const link = new URL(await page.getAttribute("#adStatus", "data-link"));
  check(link.pathname === (WEBTS ? "/webTS/" : "/web/") && link.search === "?profile=scuola", "admin: «Copia link» is for the game: " + link.href);
  await page.goto(site + admin);
  check(await editing("semplice"), "admin: with no profile asked, the simple game's");

  await page.goto(site + stats);
  server.down = true;
  await page.reload();
  await page.waitForFunction(() => /Server spento/.test(document.querySelector("[data-account]").textContent));
  check(!(await page.$("#gate")), "login: with the server off who was in goes on");
  server.down = false;
  await page.reload();
  await page.click(".account__out");
  check(await shut(page), "login: «Esci» shuts the page again");
  await page.click(".gate__button--facebook");
  await page.click(".gate__button--facebook:enabled:text('Accedi con')");
  check((await gone(page)) && JSON.stringify(server.given.at(-1)) === '["facebook",{"accessToken":"da 77"}]', "login: in with Facebook");
  server.token = "t.2"; // the old one is not good any more
  await page.reload();
  check(await shut(page), "login: a token that is over asks for the login again");
  // another server in the address never gets the token of this one
  server.token = "t.1";
  await withGoogle(page);
  await gone(page);
  const sent = [];
  await ctx.route("https://altro.example/**", (r) => { sent.push(r.request().headers().authorization); return r.abort(); });
  await page.goto(site + stats + "?db=https://altro.example");
  check((await says(page, "non risponde")) && sent.length > 0 && sent.every((h) => !h), "login: another server (?db=) does not get the token");
  await ctx.close();

  // a new browser with the server off, then on without the login set up
  ({ ctx, page } = await context());
  server.down = true;
  await page.goto(site + "db/");
  check(await says(page, "non risponde"), "login: with the server off a new browser waits");
  server.down = server.on = false;
  await page.click("#gate button");
  check((await gone(page)) && /non attivo/.test(await page.textContent("[data-account]")), "login: not set up on the server, the page is open and says so");
  Object.assign(server, { on: true, google: null, facebook: null, problem: { why: "extraComma", line: 4 } });
  await page.reload();
  check(await says(page, "una virgola di troppo, riga 4"), "login: what is wrong in the server's file is told, with the line");
  server.problem = { why: "missing", field: "google.clientId" };
  await page.reload();
  check(await says(page, "manca «google.clientId»"), "login: and what is missing in it");
  await ctx.close();
});
