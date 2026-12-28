import { DB, FIGURES, PROFILES, WEBTS, allGoals, browser, check, reactionOf, section, trackErrors, url } from "./harness.mjs";
import { fakeDb, fakeFigures } from "../fake-db.mjs";

section("serigrafia", "un disegno sulle facce della figura: scelto in build.html, sui pezzi al loro posto, spento da ⚙", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const onServer = [];
  await ctx.route(DB, fakeDb(allGoals, { made: { list: onServer } }));
  await ctx.route("**/data/profiles.json", (r) => r.fulfill({ json: PROFILES }));
  const sent = {}; // what else the server has
  await ctx.route(FIGURES, fakeFigures(onServer, sent));
  const page = await ctx.newPage();
  trackErrors(page);
  await page.goto(url.replace(/index\.html$/, WEBTS ? "buildTS/" : "build/") + "?advanced=1");
  await page.waitForFunction(() => window.kuedroBuild && document.querySelectorAll("#startFrom option").length > 2, null, { timeout: 15000 });
  await page.selectOption("#startFrom", "Cube4x4x4");
  const printed = () => page.evaluate(() => window.kuedroBuild.printed());
  check((await printed()) === 0, "print: none until a side is chosen");
  await page.click('#printSides [data-side="front"]');
  const one = await printed();
  await page.click('#printSides [data-side="top"]');
  check(one === 16 && (await printed()) === 28, `print: the cubes of the sides chosen carry it (${one}, ${await printed()})`);
  for (const side of ["front", "top"]) {
    await page.selectOption(`.pad[data-side="${side}"] select`, "text");
    await page.fill(`.pad[data-side="${side}"] input[type="text"]`, "CIAO");
  }
  await page.reload();
  await page.waitForFunction(() => window.kuedroBuild?.printed() === 28, null, { timeout: 15000 });
  check((await page.inputValue('.pad[data-side="front"] input[type="text"]')) === "CIAO", "print: still there after a reload");
  // the picture moved and resized on one side, in its flat view
  check((await page.$$eval("#printPads .pad", (l) => l.map((e) => e.dataset.side).join())) === "front,top", "print: a flat view for each side chosen");
  const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("kuedro.build.draft")).print), pad = page.locator('.pad[data-side="front"] canvas');
  await pad.scrollIntoViewIfNeeded();
  const at = await pad.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width * 0.75, at.y + at.height * 0.6, { steps: 3 });
  await page.mouse.up();
  const dragged = await draft();
  check(/^front\(2[45],-(9|10|11),100\)\.top~CIAO$/.test(dragged), `print: dragged on its side (${dragged})`);
  await page.mouse.wheel(0, -300);
  await page.waitForFunction((d) => JSON.parse(localStorage.getItem("kuedro.build.draft")).print !== d, dragged, { timeout: 5000 }).catch(() => {});
  const zoomed = Number(/,(\d+)\)/.exec(await draft())?.[1]);
  check(zoomed > 120 && zoomed < 200, `print: larger with the wheel (${await draft()})`);
  await page.click('.pad[data-side="front"] [data-act="home"]');
  check((await draft()) === "front.top~CIAO", `print: «Centra» puts it back (${await draft()})`);
  await page.focus('.pad[data-side="top"] canvas');
  await page.keyboard.press("ArrowRight");
  await page.locator('.pad[data-side="top"] [data-key="zoom"]').fill("50");
  await page.click('.pad[data-side="top"] [data-act="quarter"]');
  await page.locator('.pad[data-side="top"] [data-key="turn"]').fill("-30");
  await page.click('.pad[data-side="top"] [data-act="quarter"]');
  await page.reload();
  await page.waitForFunction(() => window.kuedroBuild?.printed() === 28, null, { timeout: 15000 });
  check((await page.textContent('.pad[data-side="top"] output')) === "50% 60°", "print: place, size and turn still there after a reload");
  // up to three pictures on a side, one an uploaded image, sent to the server at once
  const front = (what) => page.locator(`.pad[data-side="front"] ${what}`);
  await front('[data-act="add"]').click();
  await front('input[type="file"]').setInputFiles({ name: "nota.txt", mimeType: "text/plain", buffer: Buffer.from("ciao") });
  await front("small").waitFor({ timeout: 5000 }).catch(() => {});
  check(/non si apre/.test(await front("small").textContent()) && !Object.keys(sent.images ?? {}).length, "print: a file that is not an image is told");
  const large = Buffer.from((await page.evaluate(() => {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = 1600; c.height = 800;
    g.fillStyle = "#00f"; g.fillRect(0, 0, 800, 800);
    return c.toDataURL("image/png");
  })).split(",")[1], "base64");
  await front('input[type="file"]').setInputFiles({ name: "blu.png", mimeType: "image/png", buffer: large });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("kuedro.build.draft")).print.includes("*"), null, { timeout: 5000 }).catch(() => {});
  const image = /\*([0-9a-f]{16})/.exec(await draft())?.[1];
  for (let i = 0; i < 50 && !sent.images?.[image]; i++) await page.waitForTimeout(100);
  check(!!sent.images?.[image], `print: the image goes to the server (${await draft()})`);
  const size = await page.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, sent.images[image]);
  check(size.join() === "512,256", `print: made smaller (${size})`);
  await front('[data-act="add"]').click();
  check(!(await front('[data-act="add"]').isVisible()) && (await draft()).split("|").length === 3, `print: no more than three on a side (${await draft()})`);
  await front('[data-act="remove"]').click();
  const both = `front.top(2,0,50,60)~CIAO|front(25,-25,45)*${image}`;
  check((await draft()) === both, `print: one taken off (${await draft()})`);
  await page.click("#play");
  await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  check(new URL(page.url()).searchParams.get("print") === both, `print: in the address of the game (${page.url()})`);
  const inGame = () => page.evaluate(() => ({ printed: window.kuedroTest.printed(), logo: window.kuedroTest.logoShown() }));
  const empty = await inGame();
  check(!empty.printed.length && !empty.logo, "print: the pieces in the tray are plain, the square one too");
  await page.evaluate(() => window.kuedroTest.layStored());
  const { solution } = allGoals.find((g) => g.name === "Cube4x4x4");
  const wanted = Object.keys(solution).filter((n) => solution[n].some((c) => c[2] === 3 || c[1] === 3)).sort().join();
  const all = await page.waitForFunction((w) => window.kuedroTest.printed().sort().join() === w, wanted, { timeout: 15000 }).then(() => true, () => false);
  check(all, `print: in place, the pieces on the two sides carry it (${wanted}; ${(await inGame()).printed})`);
  // another browser, without the image: from the server
  await page.evaluate((id) => localStorage.removeItem("kuedro.image." + id), image);
  const asked = page.waitForResponse((a) => a.url().endsWith("/figures/images?id=" + image), { timeout: 15000 }).then((a) => a.status(), () => 0);
  await page.reload();
  check((await asked) === 200, "print: the image is read from the server where it is not kept");
  await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
  await page.evaluate(() => document.getElementById("setFacePrint").click());
  await page.waitForFunction(() => !window.kuedroTest.printed().length, null, { timeout: 5000 });
  check((await inGame()).logo, "print: turned off in ⚙, the logo on the square piece is back");
  // the general print of ⚙, for a figure with none of its own
  const start = async (query) => {
    await page.goto(url + "?advanced=1&shadows=0&" + query);
    await page.waitForFunction(() => window.kuedroTest, null, { timeout: 15000 });
    if (await page.isVisible("#goalPanel")) await page.click("#goalClose");
  };
  await start("goal=Square8x8&facePrint=1");
  await page.evaluate(() => window.kuedroTest.layStored());
  await page.click("#settingsBtn");
  await page.click('#setPrintSides [data-side="top"]');
  const many = await page.waitForFunction(() => window.kuedroTest.printed().length === 13, null, { timeout: 15000 }).then(() => true, () => false);
  check(many && !(await page.isVisible("#setPrintOwn")), `print: chosen in ⚙, on every piece of the square (${(await inGame()).printed})`);
  await page.selectOption("#setPrintWhat", "text");
  await page.fill("#setPrintText", "KUEDRO");
  check((await page.evaluate(() => window.kuedroTest.settings().print)) === "top~KUEDRO", "print: a text from ⚙");
  await start("goal=Cube4x4x4&print=front");
  // the one kept: the one in use is the cube's own, saved by «Gioca», as soon as the server says it
  check((await page.evaluate(() => JSON.parse(localStorage.getItem("kuedro.settings")).print)) === "top~KUEDRO", "print: the one of the address leaves the general one alone");
  // it comes up shining
  await start("goal=Square8x8&reactions=0");
  await page.evaluate(() => window.kuedroTest.layStored());
  const shone = await page.waitForFunction(() => window.kuedroTest.shining("T"), null, { timeout: 15000 }).then(() => true, () => false);
  check(shone, "print: comes up shining");
  // not where no solution is left; in a good place, once checked
  const letGo = async (at) => {
    await page.evaluate(() => window.kuedroTest.layStored(["T", "X", "Y"]));
    await (await page.$$("#tray .card"))[1].click(); // T from the tray
    if (at) await page.evaluate((c) => window.kuedroTest.put("T", c, 1), at);
    await page.click("#done");
    return reactionOf(page, "T");
  };
  await start("goal=Cube4x4x4&print=front.back.left.right.top.bottom");
  const bad = await letGo([1, 2, 0]);
  check(bad?.kind === "bad" && !(await inGame()).printed.includes("T"), `print: not where no solution is left (${JSON.stringify(bad)}; ${(await inGame()).printed})`);
  await page.evaluate(() => window.kuedroTest.layStored(["X", "Y"]));
  await (await page.$$("#tray .card"))[1].click();
  await page.click("#done");
  const comes = await page.waitForFunction(() => window.kuedroTest.printed().includes("T"), null, { timeout: 15000 }).then(() => true, () => false);
  check(comes, `print: comes where a solution is still there (${(await inGame()).printed})`);
  await ctx.close();
});
