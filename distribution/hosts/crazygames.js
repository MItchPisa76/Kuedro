// CrazyGames: its SDK v3 behind the Host of web-src/src/distribution/contract.ts. https://docs.crazygames.com/sdk/html5-v3/intro
// It never throws: without the SDK, off its site or before the full launch, every ad is "unavailable" and the game goes on.
const SCRIPT = "https://sdk.crazygames.com/crazygames-sdk-v3.js";
/** The ad must start within this time, or the game goes on without it. */
const START = 8000;
const LOAD = 5000;

const within = (ms, promise) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
function load() {
  return new Promise((ok, no) => {
    const script = Object.assign(document.createElement("script"), { src: SCRIPT, onload: ok, onerror: () => no(new Error("SDK not loaded")) });
    document.head.append(script);
  });
}

export async function createHost() {
  let sdk = null;
  try {
    await within(LOAD, load());
    await within(LOAD, window.CrazyGames.SDK.init());
    // "disabled" on any other site: every call would throw
    if (window.CrazyGames.SDK.environment !== "disabled") sdk = window.CrazyGames.SDK;
  } catch (e) { console.warn("CrazyGames SDK not available", e); }
  const tell = (what) => { try { sdk?.game[what](); } catch { /* only a hint for the platform */ } };
  /** One ad: true when it was seen to its end. */
  const ad = (type) => new Promise((done) => {
    if (!sdk) { done(false); return; }
    const late = setTimeout(() => done(false), START);
    try {
      sdk.ad.requestAd(type, {
        adStarted: () => clearTimeout(late),
        adFinished: () => { clearTimeout(late); done(true); },
        adError: () => { clearTimeout(late); done(false); }, // none to show, too soon, an ad blocker
      });
    } catch { clearTimeout(late); done(false); }
  });
  return {
    capabilities: Object.freeze({ midgameAds: !!sdk, rewardedAds: !!sdk }),
    async ready() {},
    gameplayStart: () => tell("gameplayStart"),
    gameplayStop: () => tell("gameplayStop"),
    showMidgameAd: async () => ((await ad("midgame")) ? "shown" : "unavailable"),
    showRewardedAd: async () => ((await ad("rewarded")) ? "rewarded" : "unavailable"),
  };
}
