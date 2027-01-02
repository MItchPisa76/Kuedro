// Only contract-level capabilities: the games own their gameplay, analytics and provider plugins.
export const PLATFORM_IDS = Object.freeze(['web', 'itch', 'crazygames', 'poki']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string';

/** Verify a packaged configuration, accepting additional fields from compatible extensions. */
export function isDistributionConfig(config) {
  return object(config) && config.schemaVersion === 2
    && [config.gameId, config.version, config.preset].every(text)
    && PLATFORM_IDS.includes(config.platform)
    && ['firestore', 'crazygames', 'local'].includes(config.storage)
    && object(config.packages) && Object.values(config.packages).every(v => ['bundled', 'download'].includes(v))
    && object(config.modules) && Object.values(config.modules).every(settings => object(settings)
      && Object.values(settings).every(v => text(v) || typeof v === 'boolean' || Number.isFinite(v)))
    && Array.isArray(config.languages) && config.languages.every(text);
}

/** What was chosen for the platform the game runs on, or null: the game must start without it, as the base game. */
export async function readDistribution(url = './distribution-config.json') {
  try {
    const response = await fetch(url), config = response.ok ? await response.json() : null;
    return isDistributionConfig(config) ? config : null;
  } catch { return null; }
}

/** The texts of a generated language by their keys, or null: the game then shows its own. Pages without modules load languages.js instead. */
export async function readLanguage(id, folder = './languages') {
  try {
    const response = await fetch(`${folder}/${encodeURIComponent(id)}.json`), file = response.ok ? await response.json() : null;
    return file?.schemaVersion === 1 ? file.texts : null;
  } catch { return null; }
}

// Local adapter: never claims a reward or sends analytics.
export function createLocalHost({device = 'unknown', namespace = 'game', platform = 'web'} = {}) {
  const values = new Map();
  const read = key => {
    try { return globalThis.localStorage?.getItem(namespace + ':' + key) ?? values.get(key) ?? null; }
    catch { return values.get(key) ?? null; }
  };
  return {
    platform, device, capabilities: Object.freeze({rewardedAds:false, midgameAds:false, cloudSave:false}),
    async ready() {}, gameplayStart() {}, gameplayStop() {},
    onPause(listener) {
      const notify = () => listener(Boolean(globalThis.document?.hidden));
      globalThis.document?.addEventListener('visibilitychange', notify);
      return () => globalThis.document?.removeEventListener('visibilitychange', notify);
    },
    async showMidgameAd() {return 'unavailable';},
    async showRewardedAd() {return 'unavailable';},
    storage: {
      async get(key) {return read(key);},
      async set(key, value) {
        values.set(key, value);
        try {globalThis.localStorage?.setItem(namespace + ':' + key, value);} catch {}
      }
    }
  };
}

/**
 * Normalise a game-owned platform plugin, without importing a vendor SDK.
 * Every optional feature requires an explicit capability AND the relevant method(s).
 * If readiness fails, fall back to the local host; failed ads never issue a reward.
 * Active cloud storage errors propagate instead of silently mixing two saves.
 */
export function createHost(adapter = {}, options = {}) {
  const local = createLocalHost(options);
  let usable = true, readiness;
  const supports = (name, method) => usable && adapter.capabilities?.[name] === true && typeof method === 'function';
  const cloud = () => supports('cloudSave', adapter.storage?.get) && supports('cloudSave', adapter.storage?.set);
  const capabilities = Object.freeze({
    get midgameAds() { return supports('midgameAds', adapter.showMidgameAd); },
    get rewardedAds() { return supports('rewardedAds', adapter.showRewardedAd); },
    get cloudSave() { return cloud(); }
  });
  const call = method => { if (usable) { try { adapter[method]?.(); } catch {} } };
  const ad = async (capability, method, results) => {
    if (!capabilities[capability]) return 'unavailable';
    try {
      const result = await adapter[method]();
      return results.includes(result) ? result : 'unavailable';
    } catch { return 'unavailable'; }
  };
  return {
    platform: local.platform, device: local.device, capabilities,
    ready() {
      return readiness ??= (async () => {
        try { await adapter.ready?.(); } catch { usable = false; }
      })();
    },
    gameplayStart() { call('gameplayStart'); },
    gameplayStop() { call('gameplayStop'); },
    onPause(listener) {
      if (usable && typeof adapter.onPause === 'function') {
        try {
          const unsubscribe = adapter.onPause(listener);
          if (typeof unsubscribe === 'function') return unsubscribe;
          return () => {};
        } catch {}
      }
      return local.onPause(listener);
    },
    showMidgameAd() { return ad('midgameAds', 'showMidgameAd', ['shown', 'unavailable']); },
    showRewardedAd() { return ad('rewardedAds', 'showRewardedAd', ['rewarded', 'unavailable', 'cancelled']); },
    storage: {
      get(key) { return cloud() ? adapter.storage.get(key) : local.storage.get(key); },
      set(key, value) { return cloud() ? adapter.storage.set(key, value) : local.storage.set(key, value); }
    }
  };
}
