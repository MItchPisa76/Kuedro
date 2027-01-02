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

/** Kuedro-style compact sponsor card. Images are embedded: no third-party requests before a click. */
export function safeBannerPicture(value) {
  return typeof value === 'string' && value.length <= 1024 * 1024
    && /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value) ? value : '';
}

/** Shared banner presentation only. The game decides when and whether to show it and owns its analytics. */
export function createAdBanner({ label, title, text, button, link, picture, onClick }, doc = globalThis.document) {
  const make = (tag, value) => {
    const node = doc.createElement(tag);
    if (value !== undefined) node.textContent = value;
    return node;
  };
  if (!doc.getElementById('shared-sdk-ad-banner-style')) {
    const style = make('style', '.sdk-ad-banner{display:flex;align-items:center;gap:10px;margin:8px 0;padding:8px 10px;border-radius:12px;background:var(--sdk-ad-bg,rgba(0,0,0,.35));color:var(--sdk-ad-color,#fff);font-size:13px;line-height:1.3;text-align:left}.sdk-ad-banner img{width:56px;height:56px;object-fit:cover;border-radius:10px;flex:none}.sdk-ad-banner div{flex:1;min-width:0;overflow-wrap:anywhere}.sdk-ad-banner small{display:block;opacity:.75}.sdk-ad-banner a.btn{flex:none;display:inline-flex;align-items:center;justify-content:center;min-height:44px;max-width:45%;padding:0 12px;margin:0;border-radius:10px;color:var(--sdk-ad-cta-color,#fff);background:var(--sdk-ad-cta-bg,#434a5e);text-decoration:none;font-weight:700;overflow-wrap:anywhere;text-align:center}');
    style.id = 'shared-sdk-ad-banner-style';
    doc.head.append(style);
  }
  const card = make('div');
  card.className = 'menuad sdk-ad-banner';
  const image = safeBannerPicture(picture);
  if (image) { const img = make('img'); img.src = image; img.alt = ''; card.append(img); }
  const body = make('div');
  body.append(make('small', label), make('b', title), ' ', text);
  card.append(body);
  try {
    const address = new URL(link);
    if (address.protocol === 'https:') {
      const action = make('a', button);
      Object.assign(action, { className:'btn btn--small', href:address.href, target:'_blank', rel:'noopener sponsored', title:button });
      if (onClick) action.addEventListener('click', onClick);
      card.append(action);
    }
  } catch { /* an invalid or absent link is never clickable */ }
  return card;
}

/** Only the materialized public ads are read by a game. Missing/invalid files do not break gameplay. */
export async function readAdCatalog(url = './own-ads.json') {
  try {
    const r = await fetch(url, { cache: 'no-cache', credentials: 'omit' });
    if (!r.ok) return null;
    const value = await r.json();
    if (value?.schemaVersion !== 1 || typeof value.gameId !== 'string' || !Array.isArray(value.ownAds)) return null;
    const words = v => object(v) && text(v.it) && text(v.en);
    const valid = a => object(a) && text(a.id) && a.on !== false && Array.isArray(a.places)
      && words(a.title) && words(a.text) && words(a.button)
      && typeof a.link === 'string' && (() => { try { return new URL(a.link).protocol === 'https:'; } catch { return false; } })();
    return { schemaVersion: 1, gameId: value.gameId, ownAds: value.ownAds.filter(valid) };
  } catch { return null; }
}
/** Select by menu/inter-game placement, local calendar day, and language. */
export function catalogAds(catalog, place, language, date = new Date()) {
  const day = [date.getFullYear(), (date.getMonth()+1).toString().padStart(2,'0'), date.getDate().toString().padStart(2,'0')].join('-');
  const words = v => language === 'it' ? v.it : v.en;
  return (catalog?.ownAds ?? []).filter(a=>a.on!==false && (!place || a.places.includes(place)) && (!a.from || a.from<=day) && (!a.to || a.to>=day))
    .map(a=>({id:a.id,title:words(a.title),text:words(a.text),button:words(a.button),link:a.link,picture:safeBannerPicture(a.picture),weight:Math.max(1,Math.min(100,Number(a.weight)||1))}));
}
export function pickCatalogAd(ads, random = Math.random()) {
  if (!ads.length) return null;
  let left = Math.max(0, Math.min(1 - Number.EPSILON, random)) * ads.reduce((n,a)=>n+a.weight,0);
  for (const a of ads) { left-=a.weight; if (left<0) return a; }
  return ads[ads.length-1];
}
