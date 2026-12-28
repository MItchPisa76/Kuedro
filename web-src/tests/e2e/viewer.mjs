import { DB, WEBTS, allGoals, browser, check, noWebGL, section, trackErrors, url } from "./harness.mjs";
import { fakeDb } from "../fake-db.mjs";

section("viewer", "viewer.html, embed.js e pezzi.html", async () => {

  // The 3D viewer (viewer.html): a solution chosen by figure and ID, from the database (answered here,
  // with the stored solution of the pyramid three times)
  {
    const pyr = allGoals.find((g) => g.name === "Pyramid2");
    const asked = [];
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 720 } });
    const page = await ctx.newPage();
    trackErrors(page, /^Questa pagina è in /); // the old address, left
    await page.route(DB, fakeDb([{ ...pyr, stored: [pyr.solution, pyr.solution, pyr.solution] }], { log: asked }));
    const viewer = url.replace(/index\.html$/, "viewer.html");
    await page.goto(viewer + "?goal=Pyramid2&id=2");
    await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    const got = await page.evaluate(() => window.kuedroViewer.loaded);
    check(got.where === "database" && got.pieces.length === 13 && got.cells === 64 && asked.includes("SELECT * FROM solutions WHERE goal='Pyramid2' LIMIT 2,1"),
      `viewer: the pyramid's solution ID 2 asked to the database, with its key, and shown (${got.pieces.length} pieces, ${got.cells} cells)`);
    const vlogos = await page.evaluate(() => window.kuedroViewer.logos());
    check(JSON.stringify(vlogos) === '["O"]', `viewer: the Kuedro logo on the square piece (${vlogos})`);
    await page.fill("#solId", "3");
    await page.click("#show");
    await page.waitForFunction(() => document.getElementById("status").classList.contains("err"));
    check(/da 0 a 2/.test(await page.textContent("#status")), "viewer: an ID past the database's solutions is told");
    await page.goto(viewer + "?goal=Square8x8&id=0&db=off");
    await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    check((await page.evaluate(() => window.kuedroViewer.loaded.where)) === "saved", "viewer: without the database the solution saved with the game");
    // a figure of the game itself (not in the database): all its solutions are there, by ID
    {
      const n = asked.length;
      await page.goto(viewer + "?goal=RockHorns&id=161");
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
      const own = await page.evaluate(() => window.kuedroViewer.loaded), said = await page.textContent("#status");
      check(own.where === "saved" && own.cells === 64 && !asked.slice(n).some((q) => /FROM solutions/.test(q)) && /161 di 162/.test(said) && !/database/.test(said), `viewer: the rock horns' last solution, without the database (${said})`);
    }
    // a server that takes its time: the figure is there meanwhile, here and in the preview of «Incorpora»
    {
      let answer = () => {};
      const slow = new Promise((ok) => { answer = ok; });
      await page.route(DB, async (r) => { await slow; await r.fallback(); });
      await page.goto(viewer + "?goal=Pyramid2&id=1");
      const cubes = (where) => where.waitForFunction(() => window.kuedroViewer?.cubes() === 64, null, { timeout: 15000 }).then(() => true, () => false);
      check((await cubes(page)) && /^Cerco/.test(await page.textContent("#status")), "viewer: the figure alone while the database does not answer");
      await page.click("#embedBtn");
      const inside = await (await page.waitForSelector("#embPrevFrame[src]")).contentFrame();
      check(await cubes(inside), "viewer: and in the preview of «Incorpora»");
      answer();
      await page.waitForFunction(() => window.kuedroViewer.loaded, null, { timeout: 15000 });
      check((await page.evaluate(() => window.kuedroViewer.cubes())) === 0 && (await page.$$("#pieces .chip")).length === 13, "viewer: then its solution");
    }
    // every option in the address, kept there, and the embed panel's link, iframe and script with them
    await page.goto(viewer + "?goal=Pyramid2&id=0&db=off&explode=30&hide=X,T&yaw=40&pitch=20&zoom=1.3&color=2050c0");
    await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    const q = new URL(page.url()).searchParams;
    check(q.get("explode") === "30" && q.get("hide") === "X,T" && q.get("yaw") === "40" && q.get("pitch") === "20" && q.get("zoom") === "1.3" && q.get("color") === "2050c0" && q.get("db") === "off"
      && (await page.$$("#pieces .chip.off")).length === 2 && (await page.inputValue("#explode")) === "30", `viewer: the options in the address are used and kept (${q})`);
    // a colour for one piece: it wins over the one for all, stays in the address, «Azzera colori» takes it away
    {
      const colors = () => page.evaluate(() => window.kuedroViewer.colors());
      const inAddress = () => new URL(page.url()).searchParams.get("piececolors");
      await page.fill('#pieces [data-piece="F"] input', "#00ff00");
      let c = await colors();
      check(c.F === "#00ff00" && c.L === "#2050c0" && inAddress() === "F-00ff00", `viewer: a piece with its own colour, the others as before (F ${c.F}, L ${c.L})`);
      await page.reload();
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
      c = await colors();
      check(c.F === "#00ff00" && c.L === "#2050c0" && (await page.inputValue('#pieces [data-piece="F"] input')) === "#00ff00", "viewer: the piece's colour is there again from the address");
      await page.click("#pieceColorsReset");
      check((await colors()).F === "#2050c0" && inAddress() === null && !(await page.isVisible("#pieceColorsReset")), "viewer: «Azzera colori» gives the piece the others' colour back");
    }
    // the tabs of the panel: one part at a time, a second tap closes it
    {
      const parts = () => page.$$eval("#side > .group:not(#tabs)", (l) => l.filter((e) => e.offsetParent).map((e) => e.id).join());
      const first = await parts();
      await page.click('[data-tab="lookBox"]');
      const second = await parts();
      await page.click('[data-tab="lookBox"]');
      check(first === "piecesBox" && second === "lookBox" && (await parts()) === "", `viewer: the panel's tabs, one open at a time or none (${first}, ${second})`);
    }
    // «Serigrafia»: a print on the sides of the figure, on the pieces that lie there, kept in the address
    {
      const printed = () => page.evaluate(() => window.kuedroViewer.printed()), q = () => new URL(page.url()).searchParams;
      check((await printed()).length === 0 && !(await page.isVisible("#printBox")), "viewer: no print at first");
      await page.click("#printBtn");
      await page.click('#printSides [data-side="front"]');
      const front = await printed();
      check(front.length > 0 && front.length < 13 && q().get("print") === "front", `viewer: the logo on the front, on the pieces seen from there (${front})`);
      await page.selectOption("#printWhat", "text");
      await page.fill("#printText", "CIAO");
      await page.fill("#logoPick", "#2050c0");
      check(q().get("print") === "front~CIAO" && q().get("logocolor") === "2050c0", `viewer: a text and its colour, in the address (${q()})`);
      await page.reload();
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
      await page.click("#printBtn");
      check((await printed()).join() === front.join() && (await page.inputValue("#printText")) === "CIAO" && (await page.inputValue("#logoPick")) === "#2050c0", "viewer: the print is there again from the address");
      await page.click('#printSides [data-side="front"]');
      await page.click("#logoDefault");
      check(!(await printed()).length && q().get("print") === "none" && !q().has("logocolor"), "viewer: no side, no print; «Oro» gives the gold back");
      await page.click('[data-tab="piecesBox"]');
    }
    // as published: /viewer (/viewerTS), where the old address goes with its parameters
    {
      const site = url.replace(/index\.html$/, ""), [game, own] = WEBTS ? ["webTS", "viewerTS"] : ["web", "viewer"];
      const back = page.url();
      await page.goto(`${site}${game}/viewer.html?goal=Pyramid2&id=0&db=off&explode=30`);
      await page.waitForURL(`**/${own}/?**`, { timeout: 15000 }).catch(() => {});
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
      const at = new URL(page.url());
      check(at.pathname === `/${own}/` && at.searchParams.get("goal") === "Pyramid2" && at.searchParams.get("explode") === "30", `viewer: the old address opens the new one (${at.pathname}${at.search})`);
      await page.click("#embedBtn");
      const [link, script] = [await page.inputValue("#embLink"), await page.inputValue("#embScript")];
      check(link.startsWith(`${site}${own}/?goal=`) && script.includes('data-kuedro="viewer"') && script.includes(`${site}${game}/js/embed.js`), "viewer: «Incorpora» gives the new address");
      check((await page.getAttribute("a.nav", "href")) === `../${game}/pezzi.html`, "viewer: the link to the pieces from the new address");
      await page.route(site + "host2.html", (r) => r.fulfill({ contentType: "text/html", body: `<!DOCTYPE html><body><div data-kuedro="viewer" data-goal="Pyramid2" data-db="off"></div><script src="${site}${game}/js/embed.js"></script></body>` }));
      await page.goto(site + "host2.html");
      check((await (await page.waitForSelector("iframe")).getAttribute("src")).startsWith(`${site}${own}/?goal=Pyramid2`), "embed.js: the solutions from the new address");
      await page.goto(back);
      await page.waitForFunction(() => window.kuedroViewer?.loaded, null, { timeout: 15000 });
    }
    // a quick drag let go while moving: the figure goes on turning by itself, then stops
    // (the gesture is made inside the page, so its timing does not depend on how busy the test machine is)
    const y0 = await page.evaluate(async () => {
      const c = document.getElementById("view"), ev = (type, x) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: 420, bubbles: true }));
      ev("pointerdown", 500);
      for (let i = 1; i <= 6; i++) { await new Promise((r) => setTimeout(r, 12)); ev("pointermove", 500 + i * 25); }
      ev("pointerup", 650);
      return window.kuedroViewer.view.yaw;
    });
    // the turn goes on with the frames drawn: on a busy machine the first one can come late, so no fixed wait
    await page.waitForFunction((y) => window.kuedroViewer.view.yaw < y - 0.02 || !window.kuedroViewer.flinging(), y0, { timeout: 20000 }).catch(() => {});
    const y1 = await page.evaluate(() => window.kuedroViewer.view.yaw);
    await page.waitForFunction(() => !window.kuedroViewer.flinging(), null, { timeout: 20000 });
    check(y1 < y0 - 0.02, `viewer: a quick drag keeps the figure turning after it is let go (${(y0 - y1).toFixed(3)} rad)`);
    await page.click("#embedBtn");
    const frame = await page.inputValue("#embFrame"), script = await page.inputValue("#embScript");
    check(frame.startsWith("<iframe src=") && frame.includes("ui=0") && frame.includes("hide=X%2CT") && script.includes('data-kuedro="viewer"') && script.includes('data-explode="30"') && script.includes("js/embed.js"),
      "viewer: «Incorpora» gives the iframe and the script with every option");
    // the zoom fixed or within limits, and the live preview at the chosen size
    await page.fill("#embZMin", "0.8");
    // the view settles while the limits are being written (its address is written again): what is typed stays
    await page.evaluate(() => { for (const key of ["ArrowUp", "ArrowDown"]) window.dispatchEvent(new KeyboardEvent("keydown", { key })); });
    await page.waitForTimeout(400);
    check((await page.inputValue("#embZMin")) === "0.8", "viewer: a limit being written is not erased when the view settles");
    await page.fill("#embZMax", "1.5"); await page.dispatchEvent("#embZMax", "change");
    await page.waitForFunction(() => { const p = new URL(location.href).searchParams; return p.get("zoommin") === "0.8" && p.get("zoommax") === "1.5"; }, null, { timeout: 20000 })
      .then(() => check(true, "viewer: zoom limits from «Incorpora», in the address"), () => check(false, `viewer: zoom limits from «Incorpora», in the address (${page.url()})`));
    await page.check("#embZLock"); await page.dispatchEvent("#embZLock", "change");
    const zBefore = await page.evaluate(() => window.kuedroViewer.view.dist);
    await page.mouse.move(150, 650); // outside the panel, over the 3D view
    await page.mouse.wheel(0, -600);
    await page.waitForTimeout(300);
    check((await page.evaluate(() => window.kuedroViewer.view.dist)) === zBefore && (await page.inputValue("#embFrame")).includes("zoomlock=1"), "viewer: a fixed zoom does not change with the wheel, and goes in the iframe");
    await page.fill("#embW", "420"); await page.fill("#embH", "300");
    // the option set last: on a slow machine the preview has already loaded once without it
    await page.waitForFunction(() => (document.getElementById("embPrevFrame").getAttribute("src") || "").includes("zoomlock=1"), null, { timeout: 20000 }).catch(() => {});
    const pv = await page.evaluate(() => { const b = document.getElementById("embPrev"); return [b.offsetWidth, b.offsetHeight, document.getElementById("embPrevFrame").getAttribute("src") || ""]; });
    check(pv[0] === 420 && pv[1] === 300 && pv[2].includes("zoomlock=1") && pv[2].includes("ui=0"), `viewer: the preview at the size chosen, with the options (${pv[0]}×${pv[1]})`);
    await page.uncheck("#embZLock"); await page.dispatchEvent("#embZLock", "change");
    // the script in another page: an iframe with the page alone, no panels
    const host = url.replace(/index\.html$/, "");
    await page.route(host + "host.html", (r) => r.fulfill({ contentType: "text/html", body: `<!DOCTYPE html><body><div data-kuedro="pezzi" data-piece="O" data-width="400" data-height="300"></div><script src="${host}js/embed.js"></script></body>` }));
    await page.goto(host + "host.html");
    const fr = await (await page.waitForSelector("iframe")).contentFrame();
    await fr.waitForFunction(() => window.kuedroPieces?.shown, null, { timeout: 15000 });
    check((await fr.evaluate(() => window.kuedroPieces.shown.current)) === "O" && (await fr.evaluate(() => document.body.classList.contains("bare"))),
      "embed.js: the pieces page in an iframe, the piece of data-piece, without panels");

    // The pieces in 3D (pezzi.html): one at a time, the jolly's forms, all together, a tap opens one
    await page.goto(url.replace(/index\.html$/, "pezzi.html") + "?piece=jolly-W3D1");
    await page.waitForFunction(() => window.kuedroPieces?.shown, null, { timeout: 15000 });
    const items = await page.evaluate(() => window.kuedroPieces.items);
    let sh = await page.evaluate(() => window.kuedroPieces.shown);
    check(items.length === 28 && sh.current === "jolly-W3D1" && sh.cubes === 5 && (await page.$$("#jolly button")).length === 16,
      `pieces: 12 pieces and 16 jolly forms, the one in the address shown (${sh.current})`);
    await page.click("#all");
    sh = await page.evaluate(() => window.kuedroPieces.shown);
    check(sh.current === "tutti" && sh.pieces.length === 28, `pieces: all together (${sh.pieces.length})`);
    const plogos = await page.evaluate(() => window.kuedroPieces.logos());
    check(JSON.stringify(plogos) === '["O"]', `pieces: the Kuedro logo on the square piece only (${plogos})`);
    // background and shadows: the picker and «Ombre», kept in the address
    await page.evaluate(() => { const i = document.getElementById("bgPick"); i.value = "#203040"; i.dispatchEvent(new Event("input")); });
    await page.click("#shadowsBtn");
    await page.waitForFunction(() => { const p = new URL(location.href).searchParams; return p.get("bg") === "203040" && p.get("shadows") === "0"; }, null, { timeout: 20000 })
      .then(() => check(true, "pieces: background colour and shadows off, in the address"), () => check(false, `pieces: background colour and shadows off, in the address (${page.url()})`));
    check((await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === "rgb(32, 48, 64)" && !(await page.evaluate(() => document.getElementById("shadowsBtn").classList.contains("on"))), "pieces: the background shows, «Ombre» off");
    await page.click("#shadowsBtn");
    // «Trasparente» and «Fessure»: bg=none and gap=0, the pieces built again without the groove
    await page.click("#clearBtn");
    await page.fill("#gapRange", "0");
    await page.waitForFunction(() => { const p = new URL(location.href).searchParams; return p.get("bg") === "none" && p.get("gap") === "0"; }, null, { timeout: 20000 })
      .then(() => check(true, "pieces: transparent background and no gaps, in the address"), () => check(false, `pieces: transparent background and no gaps, in the address (${page.url()})`));
    check((await page.evaluate(() => window.kuedroPieces.shown.pieces.length)) === 28 && (await page.isDisabled("#bgPick")), "pieces: rebuilt without gaps, the colour picker off while transparent");
    await page.click("#clearBtn");
    await page.fill("#gapRange", "80");
    await page.waitForFunction(() => new URL(location.href).searchParams.get("gap") === "80", null, { timeout: 20000 })
      .then(() => check(true, "pieces: the «Fessure» slider, gap=80 in the address"), () => check(false, `pieces: the «Fessure» slider, gap=80 in the address (${page.url()})`));
    await page.fill("#gapRange", "50");
    // «Smussatura»: bevel=0..100 in the address (sharp edges at 0)
    await page.fill("#bevelRange", "0");
    await page.waitForFunction(() => new URL(location.href).searchParams.get("bevel") === "0", null, { timeout: 20000 })
      .then(() => check(true, "pieces: the «Smussatura» slider, bevel=0 in the address"), () => check(false, `pieces: the «Smussatura» slider, bevel=0 in the address (${page.url()})`));
    await page.fill("#bevelRange", "50");
    await page.click("#roundBtn");
    await page.waitForFunction(() => new URL(location.href).searchParams.get("round") === "1", null, { timeout: 20000 })
      .then(() => check(true, "pieces: «Tonda», round=1 in the address"), () => check(false, `pieces: «Tonda», round=1 in the address (${page.url()})`));
    await page.click("#roundBtn");
    // «Luce»: intensity and colour in the address, and back from it
    await page.fill("#lightRange", "60");
    await page.evaluate(() => { const i = document.getElementById("lightPick"); i.value = "#ffcc88"; i.dispatchEvent(new Event("input")); });
    const lightSaved = await page.waitForFunction(() => { const p = new URL(location.href).searchParams; return p.get("light") === "60" && p.get("lightcolor") === "ffcc88"; }, null, { timeout: 20000 }).then(() => true, () => false);
    check(lightSaved, `pieces: the light's intensity and colour in the address (${page.url()})`);
    await page.reload();
    await page.waitForFunction(() => window.kuedroPieces?.shown, null, { timeout: 15000 });
    check((await page.inputValue("#lightRange")) === "60" && (await page.inputValue("#lightPick")) === "#ffcc88", "pieces: the light kept after a reload");
    await page.fill("#lightRange", "100");
    // the buttons work once each (each click toggles, no handler added twice)
    await page.click("#spin"); await page.click("#spin");
    check(!(await page.evaluate(() => document.getElementById("spin").classList.contains("on"))), "pieces: «Gira» on and off again");
    // inertia is an option: «Inerzia» turns it off, and the address says so
    check(await page.evaluate(() => document.getElementById("inertiaBtn").classList.contains("on")), "pieces: inertia on by default");
    await page.click("#inertiaBtn");
    await page.waitForFunction(() => new URL(location.href).searchParams.get("inertia") === "0", null, { timeout: 20000 }).then(() => check(true, "pieces: «Inerzia» off, inertia=0 in the address"), () => check(false, "pieces: «Inerzia» off, inertia=0 in the address"));
    await page.click("#inertiaBtn");
    // one colour for all: the picker shows only then, and its colour goes to the pieces and the buttons
    check(!(await page.isVisible("#colorPick")), "pieces: no colour picker while the pieces have their own colours");
    await page.click("#colors");
    check(await page.isVisible("#colorPick"), "pieces: the colour picker shows with one colour");
    await page.evaluate(() => { const i = document.getElementById("colorPick"); i.value = "#2050c0"; i.dispatchEvent(new Event("input")); });
    const sw = await page.evaluate(() => getComputedStyle(document.querySelector("#pieces button i")).backgroundColor);
    check(sw === "rgb(32, 80, 192)", `pieces: the chosen colour on the pieces (${sw})`);
    await page.click("#colors");
    const at = await page.evaluate(() => window.kuedroPieces.at("F"));
    await page.mouse.click(at.x, at.y);
    sh = await page.evaluate(() => window.kuedroPieces.shown);
    check(sh.current === "F" && sh.pieces.length === 1, `pieces: a tap on one shows it alone (${sh.current})`);
    await ctx.close();
  }
  // the logo is drawn whole and by itself (nobody touches the page): gold lines on the far and on the near half of the
  // top face of a dark square piece, and lines only, not a plain plate
  {
    const ctx = await browser.newContext({ viewport: { width: 500, height: 400 } });
    const page = await ctx.newPage();
    trackErrors(page);
    await page.goto(url.replace(/index\.html$/, "pezzi.html?piece=O&ui=0&color=202020&shadows=0&yaw=45&pitch=70"));
    const goldRows = () => page.evaluate(() => {
      const c = document.querySelector("canvas"), t = document.createElement("canvas");
      t.width = c.width; t.height = c.height;
      const g = t.getContext("2d");
      g.drawImage(c, 0, 0);
      const d = g.getImageData(0, 0, t.width, t.height).data;
      const gold = (from, to, min = 80) => { let n = 0; for (let i = from * t.width * 4; i < to * t.width * 4; i += 4) if (d[i] > min && d[i + 2] < d[i] * 0.78) n++; return n; };
      return { far: gold(100, 190), near: gold(205, 290), bright: gold(100, 290, 180) };
    });
    let rows;
    for (let i = 0; i < 40; i++) { rows = await goldRows(); if (rows.near > 200 && rows.far > 200) break; await page.waitForTimeout(100); }
    check(rows.far > 200 && rows.near > 200 && rows.far < 4000, `pieces: the logo drawn whole on the square piece (${JSON.stringify(rows)})`);
    check(rows.bright > 300, `pieces: the logo shines, brighter than its plain gold (${rows.bright})`);
    await ctx.close();
  }
  // A browser without WebGL: /web goes to /webTS (same page, same parameters), and /webTS plays there
  {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
    await ctx.addInitScript(noWebGL);
    await ctx.route("**/webTS/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>webTS</title>" }));
    const page = await ctx.newPage();
    for (const p of ["index.html?goal=Pyramid2", "viewer.html?goal=Pyramid2&id=0&db=off", "pezzi.html?piece=F"]) {
      await page.goto(url.replace(/index\.html$/, p));
      if (WEBTS) {
        // this is /webTS: it draws with the 2D canvas, no message and no redirect
        const ok = await page.waitForFunction(() => (document.querySelector("#tray .card") || window.kuedroViewer || window.kuedroPieces) && !document.getElementById("webglError"), null, { timeout: 10000 }).then(() => true, () => false);
        check(ok && !page.url().includes("/webTS/"), `no WebGL: ${p.split("?")[0]} works without WebGL`);
      } else {
        await page.waitForURL("**/webTS/**", { timeout: 5000 }).catch(() => {});
        const to = new URL(page.url()), want = p.split("?")[0];
        check(to.pathname.endsWith("/webTS/" + want) && to.search === "?" + p.split("?")[1], `no WebGL: ${want} goes to /webTS with its parameters (${to.pathname}${to.search})`);
      }
    }
    // the page that makes new figures has its own two addresses
    if (!WEBTS) {
      await ctx.route("**/buildTS/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>buildTS</title>" }));
      await page.goto(url.replace(/index\.html$/, "build/?goal=mia-x"));
      await page.waitForURL("**/buildTS/**", { timeout: 5000 }).catch(() => {});
      check(new URL(page.url()).pathname === "/buildTS/" && page.url().endsWith("?goal=mia-x"), `no WebGL: /build goes to /buildTS with its parameters (${page.url()})`);
      await ctx.route("**/viewerTS/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>viewerTS</title>" }));
      await page.goto(url.replace(/index\.html$/, "viewer/?goal=Pyramid2"));
      await page.waitForURL("**/viewerTS/**", { timeout: 5000 }).catch(() => {});
      check(new URL(page.url()).pathname === "/viewerTS/" && page.url().endsWith("?goal=Pyramid2"), `no WebGL: /viewer goes to /viewerTS with its parameters (${page.url()})`);
      await ctx.route("**/statsTS/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>statsTS</title>" }));
      await page.goto(url.replace(/index\.html$/, "stats/?goal=Onda"));
      await page.waitForURL("**/statsTS/**", { timeout: 5000 }).catch(() => {});
      check(new URL(page.url()).pathname === "/statsTS/" && page.url().endsWith("?goal=Onda"), `no WebGL: /stats goes to /statsTS with its parameters (${page.url()})`);
    }
    await ctx.close();
  }
});
