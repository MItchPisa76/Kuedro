// A distributed copy: the three files of src/distribution/contract.ts are made up here, beside the game.
import { createHash } from "node:crypto";
import { check, devices, open, section, solveWithHints } from "./harness.mjs";

const hash = (code) => createHash("sha256").update("kuedro:" + code).digest("hex");
const both = (text) => ({ it: text, en: text + " EN" });
const LOCKED = "2x4x8-__________8";
const OFFERS = {
  schemaVersion: 1, gameId: "kuedro",
  ownAds: [{ id: "libro", places: ["between", "menu"], title: both("Kuedro in legno"), text: both("Il gioco vero."), button: both("Guarda"), link: "https://www.kuedro.it/" }],
  codes: [{ hash: hash("APRITI"), gives: { bundles: ["extra"] } }, { hash: hash("ZITTO"), gives: { noAds: true } }, { hash: hash("MENO20"), gives: { percent: 20, link: "https://example.com/saldi" } }],
  bundles: [{ id: "extra", name: both("Livelli extra"), access: "locked", figures: [{ code: LOCKED, title: "Mattone" }] }],
};
/** host.js of a platform that says what it was asked; its ads answer with these. */
const HOST = (midgame, rewarded) => `export async function createHost() {
  const log = (globalThis.hostLog = []), say = (x) => { log.push(x); };
  return { capabilities: { midgameAds: true, rewardedAds: true }, async ready() { say("ready"); }, gameplayStart() { say("start"); }, gameplayStop() { say("stop"); },
    async showMidgameAd() { say("midgame"); return "${midgame}"; }, async showRewardedAd() { say("rewarded"); return "${rewarded}"; } };
}`;
/** Opens a copy of the game with these modules on. */
async function distributed(modules, { query = "simple", host = null, device = { viewport: { width: 1280, height: 800 } } } = {}) {
  const { ctx, page } = await open(device, query);
  const asked = [];
  await ctx.route(/\/(index\.html)?(\?.*)?$/, async (r) => {
    if (r.request().resourceType() !== "document") return r.fallback();
    const answer = await r.fetch();
    await r.fulfill({ response: answer, body: (await answer.text()).replace("<html ", '<html data-distribution="./" ') });
  });
  await ctx.route("**/distribution-config.json", (r) => { asked.push("config"); return r.fulfill({ json: { schemaVersion: 2, platform: "prova", modules } }); });
  await ctx.route("**/offers.json", (r) => r.fulfill({ json: OFFERS }));
  await ctx.route("**/host.js", (r) => r.fulfill({ contentType: "text/javascript", body: host ?? "" }));
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  return { ctx, page, asked };
}
const own = { between: true, menu: true, every: 1, minutes: 0 };
const useCode = async (page, code) => { await page.fill("#offer input", code); await page.click("#offer [data-choice=use]"); };

section("offerte", "Una copia distribuita: pubblicità nostre e della piattaforma, codici, pacchetti di livelli", async () => {
  // the plain game asks for none of it
  let { ctx, page } = await open({ ...devices["Pixel 5"] }, "simple");
  const asked = [];
  page.on("request", (r) => asked.push(r.url()));
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  check(!asked.some((u) => /distribution-config|offers\.json|host\.js/.test(u)), "offers: the plain game asks for no file of them");
  check(!(await page.isVisible("#menuAd")) && !(await page.isVisible("#codeBtn")) && !(await page.$(".card--locked")), "offers: nor shows anything");
  await ctx.close();

  // our ads, codes, a locked bundle, on a phone
  ({ ctx, page } = await distributed({ "own-ads": own, codes: {} }, { device: { ...devices["Pixel 5"] } }));
  check((await page.textContent("#menuAd")).startsWith("PubblicitàKuedro in legno"), "offers: our ad in the menu, and it says it is one");
  const locked = page.locator(".card--goal.card--locked");
  check((await locked.count()) === 1 && /Livelli extra/.test(await locked.textContent()), "offers: the figure of the bundle is there, locked");
  await locked.click();
  check((await page.textContent("#offerTitle")) === "Livelli extra", "offers: it says which bundle it is of");
  await page.click("#offer [data-choice=code]");
  await useCode(page, "sbagliato");
  check((await page.isVisible("#offer")) && /non c'è/.test(await page.textContent(".offer__note")), "offers: a wrong code");
  await useCode(page, "apri-ti");
  await page.waitForFunction(() => !document.querySelector(".card--locked"));
  check(!(await page.isVisible("#offer")), "offers: a good code opens the bundle");
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  check(!(await page.$(".card--locked")), "offers: still open later");
  await page.click("#codeBtn");
  await useCode(page, "MENO20");
  await page.waitForSelector("#offer [data-choice=shop]");
  check((await page.textContent("#offerTitle")) === "Sconto del 20%" && (await page.getAttribute("#offer [data-choice=shop]", "href")) === "https://example.com/saldi", "offers: a discount goes to the shop");
  await page.click("#offer [data-choice=close]");
  await page.click("#codeBtn");
  await useCode(page, "zitto");
  await page.waitForSelector("#menuAd", { state: "hidden" });
  check(true, "offers: a code takes the ads away");
  await page.click(`.card--goal:has-text("Mattone")`);
  await page.waitForURL(/goal=mia-/);
  await page.waitForSelector("#tray .card", { state: "attached" });
  check((await page.textContent("#goalName")) === "Mattone", "offers: the figure of the bundle is played");
  await ctx.close();

  // between two games: the platform's ad; ours when it has none
  for (const [midgame, ours] of [["shown", false], ["unavailable", true]]) {
    ({ ctx, page } = await distributed({ ads: { every: 1, minutes: 0, rewarded: true }, "own-ads": own }, { query: "?goal=Cube4x4x4", host: HOST(midgame, "rewarded"), device: { ...devices["Pixel 5"] } }));
    await solveWithHints(page);
    await page.click("#again");
    await page.waitForFunction(() => window.hostLog.includes("midgame"));
    if (ours) {
      await page.waitForSelector("#offer[open]");
      check((await page.textContent("#offerTitle")) === "Kuedro in legno" && (await page.isVisible("#solved")), "offers: the platform has no ad, ours shows, the game waits");
      await page.click("#offer [data-choice=close]");
    }
    await page.waitForSelector("#solved", { state: "hidden" });
    const log = await page.evaluate(() => window.hostLog);
    check(!(await page.isVisible("#offer")) && !(await page.$("[inert]")) && log[0] === "ready" && log.includes("start") && log.includes("stop"), `offers: then the next game (${midgame}): ${log}`);
    await ctx.close();
  }

  // a video for one more hint
  ({ ctx, page } = await distributed({ ads: { every: 1, minutes: 0, rewarded: true } }, { query: "?hintMax=1&goal=Cube4x4x4", host: HOST("shown", "rewarded") }));
  const shown = () => page.evaluate(() => window.kuedroTest.hint()?.seq ?? -1);
  await page.click("#hint");
  await page.waitForFunction(() => document.querySelector("#hintLeft").textContent === "0", null, { timeout: 15000 });
  const first = await shown();
  await page.evaluate(() => window.kuedroTest.placeHint());
  await page.click("#hint");
  await page.click("#offer [data-choice=video]");
  await page.waitForFunction(() => document.querySelector("#hintLeft").textContent === "1");
  await page.reload();
  await page.waitForSelector("#tray .card", { state: "attached" });
  check((await page.textContent("#hintLeft")) === "1" && first >= 0, "offers: a video gives one more hint, kept over a reload");
  await ctx.close();
});
