import { check, hint, open, section, url } from "./harness.mjs";

section("aiuto-misto", "Aiuto «Mista»: prima i pezzi fuori dalla figura, poi quale pezzo e dove va", async () => {
  const { ctx, page } = await open({ viewport: { width: 1000, height: 760 } });
  await page.goto(url + "?advanced=1&goal=Square8x8&shadows=0&hints=4");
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
  // a piece in its place held, one still out: the hint is for the one out
  await page.click("#done");
  await (await page.$$("#tray .card"))[["X", "T", "U", "W", "Z", "V", "N", "F", "Y", "L", "P", "O", "Jolly"].indexOf(two.hint.piece)].click();
  const held = await tap();
  check(held.hint && held.hint.piece === other.out && (await page.textContent("#pieceName")).includes(other.out), `mixed hint: also with a well placed piece in hand (${held.toast})`);
  await ctx.close();
});
