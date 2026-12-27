import { DB, FIGURES, PROFILES, WEBTS, browser, check, goalsJson, rowOf, section, trackErrors, url } from "./harness.mjs";
import { fakeDb, fakeFigures } from "../fake-db.mjs";
import { encodeFigure } from "../../js/figures.js";
import { SEARCH_VERSION } from "../../js/cover-search.js";

section("fonti", "⚙ «Leggi figure e soluzioni da»: le tabelle goals, goalsNT e figures", async () => {
  const cube = goalsJson.find((g) => g.name === "Cube4x4x4"), horns = goalsJson.find((g) => g.name === "RockHorns");
  const slab = [];
  for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 4; z++) slab.push([x, y, z]);
  const solutionRow = (goal, { idOf }, sol) => ({ goal, ...Object.fromEntries(Object.entries(sol).map(([n, cs]) =>
    ["hash_" + n, cs.map(idOf).sort((a, b) => a - b).map((i) => String(i).padStart(2, "0")).join("").padEnd(10, "0")])) });
  const brick = rowOf("Mattone d'oro", slab, 9), same = rowOf("Il mio cubo", cube.cells, 7), rock = rowOf("Città 🤘", horns.cells, 8);
  const nt = { goals: [brick.row, same.row, rock.row], solutions: [solutionRow("Il mio cubo", same, cube.solution), solutionRow("Città 🤘", rock, horns.solution), solutionRow("Città 🤘", rock, horns.solution)],
    searches: [{ goal: "Il mio cubo", version: SEARCH_VERSION, share: 1, found: 4 }, { goal: "Città 🤘", version: SEARCH_VERSION, share: 1, found: 2 }, { goal: "Mattone d'oro", version: SEARCH_VERSION, share: 0.5, found: 3 }] };
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 } }), asked = [];
  await ctx.route(DB, fakeDb(goalsJson, { nt, log: asked, first: { [encodeFigure(slab)]: new Set(["A"]) } }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  const other = slab.map(([x, y, z]) => [z, x, y]);
  await ctx.route(FIGURES, fakeFigures([{ code: encodeFigure(slab), title: "Vecchio nome" }, { code: encodeFigure(other), title: "Solo vecchia" }]));
  const page = await ctx.newPage();
  trackErrors(page, /status of 500 .*\/query/); // the busy server
  const shown = () => page.$$eval("#goalGrid .card", (l) => l.filter((e) => e.offsetParent).map((e) => e.querySelector(".card__label").textContent).join());
  const becomes = async (want, text) => {
    for (let i = 0; i < 100 && (await shown()) !== want; i++) await page.waitForTimeout(100);
    check((await shown()) === want, `sources: ${text} (${await shown()})`);
  };
  const openMenu = async (query) => {
    await page.goto(url + "?advanced=1&shadows=0&" + query);
    await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
    if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn");
  };
  const tap = async (source) => {
    await page.click("#settingsBtn");
    await page.click(`#setSources button:text-is("${source}")`);
    await page.click("#settingsClose");
    await page.click("#goalBtn");
  };
  const game = "Quadrato 8×8,Triangolo,Cubo 4×4×4,Piramide,Prisma 6×6×2,Tre cubi,Rock n' Roll";
  await openMenu("goal=Cube4x4x4");
  await becomes(game + ",Mattone d'oro", "at first goals and goalsNT, a figure in both once");
  /** The table written on each card shown. */
  const tables = () => page.$$eval("#goalGrid .card", (l) => l.filter((e) => e.offsetParent).map((e) => e.querySelector(".card__table").dataset.table).join());
  check((await tables()) === "goals,goals,goals,goals,goals,goals,goalsNT,goalsNT", `sources: each card tells its table, the game's own figure that of the server (${await tables()})`);
  // the colour of the table's name: are all the solutions there?
  const coverage = () => page.$$eval("#goalGrid .card", (l) => Object.fromEntries(l.filter((e) => e.offsetParent).map((e) => {
    const t = e.querySelector(".card__table");
    return [e.querySelector(".card__label").textContent, { is: t.dataset.coverage, color: getComputedStyle(t).backgroundColor, title: t.title }];
  })));
  await page.waitForFunction(() => document.querySelector('.card__table[data-coverage="done"]'), null, { timeout: 15000 }).catch(() => {});
  {
    const c = await coverage(), cubeCard = c["Cubo 4×4×4"], brickCard = c["Mattone d'oro"], rockCard = c["Rock n' Roll"];
    check(rockCard.is === "done" && rockCard.color === "rgb(31, 122, 61)", `sources: a figure searched to the end is green (${JSON.stringify(rockCard)})`);
    check(brickCard.is === "open" && /esplorato 50%/.test(brickCard.title) && ![rockCard.color, c.Piramide.color].includes(brickCard.color), `sources: half searched, between green and orange (${JSON.stringify(brickCard)})`);
    check(cubeCard.is === "open" && /1 soluzioni su 4, il 25%/.test(cubeCard.title), `sources: a figure of goals against the search of its shape (${cubeCard.title})`);
    const texts = await page.$$eval("#goalGrid .card", (l) => Object.fromEntries(l.map((e) => [e.querySelector(".card__label").textContent, [...e.querySelectorAll(".card__table")].map((t) => t.textContent).join(" + ")])));
    check(texts["Cubo 4×4×4"] === "goals 1 · 25% + goalsNT 4" && texts["Rock n' Roll"] === "goalsNT 2" && texts["Mattone d'oro"] === "goalsNT 3 · 50% + figures 1 · incompleto?",
      `sources: on each card the solutions in every table that has some, with the state of those not complete (${JSON.stringify(texts)})`);
    check(c.Piramide.is === "open" && /non si sa/.test(c.Piramide.title), `sources: never searched, orange (${JSON.stringify(c.Piramide)})`);
  }
  await tap("figures");
  await becomes(game + ",Mattone d'oro,Solo vecchia", "with figures, those only there");
  check((await tables()).endsWith("goalsNT,goalsNT,figures"), `sources: also that of figures (${await tables()})`);
  await tap("figures");
  await tap("goals");
  await becomes("Il mio cubo,Città 🤘,Mattone d'oro", "goalsNT alone, in the order of the levels");
  await tap("goalsNT");
  await becomes("Il mio cubo,Città 🤘,Mattone d'oro", "one source at least stays on");
  // the solutions come from the table of the figure's source
  asked.length = 0;
  await page.click('#goalGrid .card:has(.card__label:text-is("Il mio cubo"))');
  await page.waitForURL(/goal=mia-/, { timeout: 15000 });
  await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  if (!(await page.isVisible("#previewPanel"))) { if (!(await page.isVisible("#goalPanel"))) await page.click("#goalBtn"); await page.click("#chStart"); }
  await page.waitForFunction(() => { const p = window.kuedroTest.preview(); return p.open && !p.busy && p.solution; }, null, { timeout: 15000 });
  check((await page.textContent("#pvSource")) === "Soluzioni esistenti: 1 · origine dati: database" && asked.some((q) => /^SELECT hash_X.* FROM solutionsNT .* LIMIT 0,1$/.test(q)) && !asked.some((q) => /FROM solutions /.test(q)),
    `sources: the solutions of a figure of goalsNT are read from solutionsNT (${await page.textContent("#pvSource")}; ${asked.join(" | ")})`);
  // viewer.html: the figures of goalsNT in a group of their own, with the solutions of solutionsNT
  {
    rock.row.opts = JSON.stringify({ print: "top~CIAO 🤘" });
    const viewer = url.replace(/index\.html$/, "viewer.html"), loaded = () => page.evaluate(() => window.kuedroViewer.loaded);
    await page.goto(viewer + "?goal=Cube4x4x4&id=0");
    await page.waitForFunction(() => window.kuedroViewer?.loaded && document.querySelectorAll("#goal optgroup").length === 2, null, { timeout: 15000 });
    const names = await page.$$eval("#goal optgroup:last-child option", (l) => l.map((o) => o.textContent).join());
    check(names === "Il mio cubo,Città 🤘,Mattone d'oro" && (await loaded()).table === "goals", `sources: viewer.html, «Forma» has the figures of goalsNT too (${names})`);
    asked.length = 0;
    await page.selectOption("#goal", { label: "Città 🤘" });
    await page.waitForFunction(() => window.kuedroViewer.loaded.goal === "Città 🤘", null, { timeout: 15000 });
    await page.click("#next");
    await page.waitForFunction(() => window.kuedroViewer.loaded.id === 1, null, { timeout: 15000 });
    const got = await loaded(), q = new URL(page.url()).searchParams;
    check(got.cells === 64 && got.pieces.length === 13 && q.get("table") === "goalsNT" && q.get("goal") === "Città 🤘" && asked.some((s) => /^SELECT hash_X.* FROM solutionsNT .* LIMIT 1,1$/.test(s)) && !asked.some((s) => /FROM solutions /.test(s)),
      `sources: viewer.html shows a solution of solutionsNT (${asked.join(" | ")})`);
    const ownPrint = () => page.evaluate(() => window.kuedroViewer.printed().length);
    check((await ownPrint()) > 0 && !q.has("print"), "sources: viewer.html, the figure's own print (goalsNT.opts)");
    await page.click("#printBtn");
    await page.click('#printSides [data-side="top"]');
    check((await ownPrint()) === 0 && (await page.isVisible("#printOwn")), "sources: viewer.html, the figure's own print taken off");
    await page.click("#printOwn");
    check((await ownPrint()) > 0 && !new URL(page.url()).searchParams.has("print"), "sources: viewer.html, «Della figura» puts it back");
    await page.reload();
    await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    check((await loaded()).goal === "Città 🤘" && (await loaded()).id === 1, "sources: viewer.html opens it again from the address");
    await page.selectOption("#goal", { label: "Mattone d'oro" });
    await page.waitForFunction(() => document.getElementById("status").classList.contains("err"), null, { timeout: 15000 });
    check(/nessuna soluzione/.test(await page.textContent("#status")) && !(await page.$("#pieces .chip")), "sources: viewer.html, a figure without solutions is told, no pieces of another");
    // a search is filling solutionsNT: the server refuses while it writes, and the solutions come while the page is open
    let refused = 0;
    await ctx.route(DB, (r) => (refused++ < 2 ? r.fulfill({ status: 500, headers: { "Access-Control-Allow-Origin": "*" }, body: "SQLITE_BUSY: database is locked" }) : r.fallback()));
    nt.solutions.push({ ...solutionRow("Mattone d'oro", brick, cube.solution), hash_X: "0102030405" });
    await page.click("#show");
    await page.waitForFunction(() => window.kuedroViewer.loaded.goal === "Mattone d'oro", null, { timeout: 15000 }).catch(() => {});
    check((await loaded()).goal === "Mattone d'oro" && refused > 2, `sources: viewer.html, a solution found meanwhile, after the server was busy (${await page.textContent("#status")})`);
    await page.goto(viewer + "?goal=Città 🤘&table=goalsNT&db=off");
    await page.waitForFunction(() => document.getElementById("status").classList.contains("err"), null, { timeout: 15000 });
    check(/non si possono leggere/.test(await page.textContent("#status")) && new URL(page.url()).searchParams.get("goal") === "Città 🤘", "sources: viewer.html without the server says so, the address stays");
  }
  // the database not answering: red
  {
    const down = await browser.newContext({ viewport: { width: 1000, height: 760 } });
    await down.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
    await down.route(DB, (r) => r.fulfill({ status: 500, headers: { "Access-Control-Allow-Origin": "*" }, body: "SQLITE_ERROR" }));
    const p = await down.newPage();
    await p.goto(url + "?advanced=1&shadows=0&goal=Cube4x4x4");
    await p.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
    if (!(await p.isVisible("#goalPanel"))) await p.click("#goalBtn");
    const red = await p.waitForFunction(() => document.querySelectorAll('.card__table[data-table="goals"][data-coverage="error"]').length === 6, null, { timeout: 15000 }).then(() => true, () => false);
    check(red && (await p.$eval('.card__table[data-table="goals"]', (e) => getComputedStyle(e).backgroundColor)) === "rgb(192, 33, 28)", "sources: the database in error, the names of the tables are red");
    await down.close();
  }
  // build.html: both groups to start from
  await page.goto(url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/"));
  await page.waitForFunction(() => document.querySelectorAll("#startFrom optgroup").length === 2, null, { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => /^🟢/.test(document.querySelector("#startFrom optgroup:last-child option")?.textContent), null, { timeout: 15000 }).catch(() => {});
  const groups = await page.$$eval("#startFrom optgroup", (l) => l.map((g) => g.label + ": " + [...g.children].map((o) => o.textContent).join(" | ")));
  check(groups.length === 2 && /^Figure del gioco \(goals\): 🟠 Quadrato.* \| 🟠 Cubo 4×4×4 \(goals 1 · 25%, goalsNT 4\)/.test(groups[0])
    && groups[1] === "Figure create (goalsNT): 🟢 Il mio cubo (goalsNT 4, goals 1 · 25%) | 🟢 Città 🤘 (goalsNT 2) | 🟠 Mattone d'oro (goalsNT 3 · 50%, figures 1 · incompleto?)",
    `sources: the list of figures in build.html has goals and goalsNT, with the state of their solutions (${groups.join(" / ")})`);
  await ctx.close();
});
