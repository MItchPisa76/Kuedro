// Reads what goes with a distributed copy (contract.ts). Anything missing or wrong: the plain game, never an error for the player.
import type { Config, Distribution, Host, Offers } from "./contract.js";

const NOTHING: Distribution = {
  config: { schemaVersion: 2, platform: "", modules: {} },
  offers: { schemaVersion: 1, gameId: "", ownAds: [], codes: [], bundles: [] },
  host: null,
};

/** folder: what data-distribution says on <html>, from the page ("./"); null: nothing is asked. */
export async function loadDistribution(folder: string | null): Promise<Distribution> {
  if (folder === null) return NOTHING;
  const at = (name: string) => new URL(folder + name, document.baseURI).href;
  const json = async (name: string) => {
    const answer = await fetch(at(name), { cache: "no-cache" });
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    return answer.json();
  };
  try {
    const [config, offers] = await Promise.all([json("distribution-config.json") as Promise<Config>, json("offers.json") as Promise<Offers>]);
    if (config.schemaVersion !== 2 || offers.schemaVersion !== 1) throw new Error("unknown version");
    return { config, offers, host: config.modules.ads ? await loadHost(at("host.js")) : null };
  } catch (e) {
    console.warn("Distribution not read, the plain game starts", e);
    return NOTHING;
  }
}
async function loadHost(address: string): Promise<Host | null> {
  try { return await (await import(address)).createHost(); } catch (e) { console.warn("No ads of the platform", e); return null; }
}
