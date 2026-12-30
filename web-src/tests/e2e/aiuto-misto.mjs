import { DB, allGoals, check, open, section, url } from "./harness.mjs";
import { fakeDb } from "../fake-db.mjs";

section("aiuto-misto", "Aiuto «Mista»: prima i pezzi fuori dalla figura, poi quale pezzo e dove va", async () => {
  const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } });
  await page.goto(url + "?advanced=1&goal=Square8x8&shadows=0&hints=4&hintLocal=14"); // the device always searches: the stand-in database has one solution
  await page.waitForSelector("#tray .card", { state: "attached" });
  const shown = () => page.evaluate(() => window.kuedroTest.hint());
  const tap = async () => {
    const n = await page.evaluate(() => window.kuedroTest.hintCount());
    await page.click("#hint");
    await page.waitForFunction((k) => window.kuedroTest.hintCount() > k, n, { timeout: 15000 });
    return { hint: await shown(), toast: await page.textContent("#toast") };
  };
  const name = (toast) => toast.match(/Prova con (?:Pezzo )?(\w+)/)?.[1];
  // nothing out of the figure: the piece, then its place, then another place
  const one = await tap(), two = await tap(), three = await tap();
  check(!one.hint && !!name(one.toast), `mixed hint: the first tap only names a piece (${one.toast})`);
  check(two.hint && (await page.evaluate((n) => window.kuedroTest.piece(n).onBoard, two.hint.piece)) === false && two.toast.includes(name(one.toast)), `mixed hint: the second shows where it goes (${two.toast})`);
  check(three.hint && three.hint.piece === two.hint.piece && three.hint.k !== two.hint.k, "mixed hint: the third shows another place of the same piece");
  await page.evaluate(() => window.kuedroTest.placeHint());
  await page.waitForTimeout(150);
  // the next piece named, but another one laid round the figure and let go: the hint is for that one, at once
  const next = await tap();
  check(!next.hint && !!name(next.toast), `mixed hint: after a piece in its place, the next is named (${next.toast})`);
  const other = await page.evaluate((not) => {
    const out = ["T", "U", "W", "Z"].find((n) => !not.includes(n) && !window.kuedroTest.piece(n).onBoard);
    return { out, card: ["X", "T", "U", "W", "Z"].indexOf(out) };
  }, [name(next.toast)]);
  await (await page.$$("#tray .card"))[other.card].click();
  await page.click("#done");
  const loose = await tap();
  check(loose.hint && loose.hint.piece === other.out, `mixed hint: a piece out of the figure gets its place at once (${other.out}, ${loose.toast})`);
  // a piece in the figure held, with another one still out: the hint is for the one held, left out of the question to the database
  const asked = [];
  await ctx.route(DB, fakeDb(allGoals, { log: asked }));
  await page.click("#done");
  const held = two.hint.piece;
  await (await page.$$("#tray .card"))[["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O", "Jolly"].indexOf(held)].click();
  const right = await tap();
  check(!right.hint && right.toast.includes(held) && right.toast.includes("già in un posto giusto") && (await page.textContent("#pieceName")).includes(held), `mixed hint: a well placed piece in hand is told to be right (${right.toast})`);
  const sql = asked.filter((q) => q.startsWith("SELECT DISTINCT"));
  check(sql.length === 1 && sql[0].includes(`DISTINCT hash_${held} `) && !sql[0].includes(`hash_${held}=`), `mixed hint: the database is asked for the places of the piece in hand, which is not among those placed (${sql})`);
  const elsewhere = await tap();
  check(elsewhere.hint && elsewhere.hint.piece === held && !elsewhere.hint.there, `mixed hint: then another place for it (${elsewhere.toast})`);
  await ctx.close();
});

section("aiuto-ricerca", "Aiuto: sul dispositivo cerca solo se mancano meno pezzi di quelli scelti in ⚙", async () => {
  const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } });
  const start = async (query, except) => {
    await page.goto(url + "?advanced=1&goal=Square8x8&shadows=0&hints=2&fresh" + query);
    await page.waitForSelector("#tray .card", { state: "attached" });
    if (await page.isVisible("#goalClose")) await page.click("#goalClose");
    if (except) await page.evaluate((x) => window.kuedroTest.layStored(x), except);
  };
  const tap = async () => {
    await page.click("#hint");
    await page.waitForFunction(() => !/Cerco una posizione/.test(document.getElementById("toast").textContent), null, { timeout: 15000 });
    return { hint: await page.evaluate(() => window.kuedroTest.hint()), toast: await page.textContent("#toast") };
  };
  // 13 missing: the one place of the solutions known, and no other however many taps
  await start("");
  const one = await tap(), two = await tap();
  check(one.hint && two.hint && one.hint.k === two.hint.k && two.toast.includes("non ci sono altre posizioni"), `hint search: with 13 missing only the places of the database (${two.toast})`);
  // a piece where no known solution has it, 12 missing: no search, and it says why
  await start("&hintLocal=14");
  await tap();
  const other = await tap();
  check(other.hint && other.hint.k !== one.hint.k, "hint search: with 14 the device always searches");
  await page.evaluate(() => window.kuedroTest.placeHint());
  await page.click("#settingsBtn");
  check((await page.textContent("#setHintLocalOut")) === "14" && await page.isVisible("#setHintLocal"), "hint search: the number is in ⚙");
  await page.$eval("#setHintLocal", (el) => { el.value = 5; el.dispatchEvent(new Event("input")); });
  await page.click("#settingsClose");
  const none = await tap();
  check(!none.hint && none.toast.includes("non ci sono soluzioni nel database") && none.toast.includes("Mancano 12 pezzi"), `hint search: no solution in the database, no search on the device (${none.toast})`);
  // 4 missing: the device searches, also without the database
  await start("&db=off", ["X", "T", "U", "Jolly"]);
  const few = await tap();
  check(!!few.hint, `hint search: with 4 missing a place is found without the database (${few.toast})`);
  await ctx.close();
});

section("aiuto-massimo", "Aiuto: un massimo per partita", async () => {
  const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } });
  const load = async (query) => {
    await page.goto(url + "?advanced=1&goal=Square8x8&shadows=0&hintLocal=14" + query);
    await page.waitForSelector("#tray .card", { state: "attached" });
  };
  const tap = async () => {
    await page.evaluate(() => { document.getElementById("toast").textContent = ""; });
    await page.click("#hint");
    await page.waitForFunction(() => !/^$|Cerco una posizione/.test(document.getElementById("toast").textContent), null, { timeout: 15000 });
    return { hint: await page.evaluate(() => window.kuedroTest.hint()), toast: await page.textContent("#toast") };
  };
  const left = () => page.textContent("#hintLeft");
  await load("&hints=4");
  check(!(await page.isVisible("#hintLeft")), "hint limit: none by default");
  await page.click("#settingsBtn");
  await page.$eval("#setHintMax", (el) => { el.value = 2; el.dispatchEvent(new Event("input")); });
  check((await page.textContent("#setHintMaxOut")) === "2", "hint limit: the number is in ⚙");
  await page.click("#settingsClose");
  check((await left()) === "2" && await page.isVisible("#hintLeft"), "hint limit: the hints left are on the button");
  // «Mista»: the piece and then its place are one hint
  const named = await tap(), after = await left(), place = await tap();
  check(!named.hint && after === "1" && place.hint && (await left()) === "1", `hint limit: a piece and its place are one (${after}, ${await left()})`);
  await page.evaluate(() => window.kuedroTest.placeHint());
  await page.waitForTimeout(150);
  await tap();
  const second = await tap();
  check(second.hint && second.hint.piece !== place.hint.piece && (await left()) === "0", `hint limit: the second is the last (${second.toast})`);
  const again = await tap();
  check(again.hint && again.hint.k === second.hint.k, `hint limit: the last one can be seen again (${again.toast})`);
  await page.evaluate(() => window.kuedroTest.placeHint());
  await page.waitForTimeout(150);
  const none = await tap();
  check(!none.hint && none.toast.includes("Aiuti finiti") && none.toast.includes("2"), `hint limit: then no more (${none.toast})`);
  await page.click("#undo");
  check((await left()) === "0", "hint limit: undoing gives none back");
  await load("&hints=4");
  check((await left()) === "0", "hint limit: a reload gives none back");
  await page.evaluate(() => window.kuedroTest.restart());
  check((await left()) === "2", "hint limit: a new game has them all");
  await load("&hints=4");
  check((await left()) === "2", "hint limit: still all after a reload");
  // asked with no piece laid, then the page loaded again
  await load("&hints=2&hintMax=1");
  const only = await tap();
  await load("&hints=2&hintMax=1");
  check(only.hint && (await left()) === "0", "hint limit: kept also with no piece laid");
  await ctx.close();
});
