import { createHost, createLocalHost, PLATFORM_IDS, readDistribution } from "./sdk.js?v=059d0a671b";
const NOTHING = {
    config: { schemaVersion: 2, platform: "", modules: {} },
    offers: { schemaVersion: 1, gameId: "", ownAds: [], codes: [], bundles: [] },
    host: null,
};
/** folder: what data-distribution says on <html>, from the page ("./"); null: nothing is asked. */
export async function loadDistribution(folder) {
    if (folder === null)
        return NOTHING;
    const at = (name) => new URL(folder + name, document.baseURI).href;
    const json = async (name) => {
        const answer = await fetch(at(name), { cache: "no-cache" });
        if (!answer.ok)
            throw new Error(`${name}: ${answer.status}`);
        return answer.json();
    };
    try {
        const [shared, offers] = await Promise.all([readDistribution(at("distribution-config.json")), json("offers.json")]);
        const config = shared ? { schemaVersion: 2, platform: shared.platform, modules: shared.modules } : await json("distribution-config.json");
        if (config.schemaVersion !== 2 || offers.schemaVersion !== 1)
            throw new Error("unknown version");
        const preview = shared?.preset === "sdk-preview";
        const platform = PLATFORM_IDS.includes(config.platform) ? config.platform : "web";
        return { config, offers, host: preview ? createLocalHost({ platform, namespace: "kuedro-sdk-preview" }) : config.modules.ads ? await loadHost(at("host.js"), platform) : null };
    }
    catch (e) {
        console.warn("Distribution not read, the plain game starts", e);
        return NOTHING;
    }
}
async function loadHost(address, platform) {
    try {
        return createHost(await (await import(address)).createHost(), { platform, namespace: "kuedro" });
    }
    catch (e) {
        console.warn("No ads of the platform", e);
        return null;
    }
}
