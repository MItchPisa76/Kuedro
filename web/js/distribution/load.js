import { createHost, createLocalHost, isDistributionConfig, PLATFORM_IDS } from "./sdk.js?v=6d8dc57471";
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
        // read here and not with readDistribution of the SDK: that one may take a config of minutes ago from the browser's cache
        const [config, offers] = await Promise.all([json("distribution-config.json"), json("offers.json")]);
        if (config.schemaVersion !== 2 || offers.schemaVersion !== 1)
            throw new Error("unknown version");
        const preview = isDistributionConfig(config) && config.preset === "sdk-preview"; // the pages of /test/ (scripts/sdk-preview.mjs)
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
