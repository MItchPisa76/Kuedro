// The border between the game and whoever distributes it. The game knows no platform: beside a distributed copy of it there
// are three files, made outside (distribution/ of MItchPisa76/Kuedro, where the CI copies this file), and here is all the game expects of them.
//   distribution-config.json   what was chosen for this platform: the modules that are on, with their settings
//   offers.json                own ads, discount codes and bundles of levels of this platform
//   host.js                    only with the platform's own ads: createHost() speaks with its SDK
// Without them (data-distribution is not on <html>) the game is the plain one and asks for none of them.

/** A text in the two languages of the source; the other languages of the game show the English one. */
export interface Words2 { it: string; en: string }

/** distribution-config.json: the part the game uses. A module that is not there is off. */
export interface Config {
  schemaVersion: 2;
  platform: string;
  modules: {
    /** the platform's ads: one every `every` finished figures, at least `minutes` apart; `rewarded`: a video for one more hint */
    ads?: { every: number; minutes: number; rewarded: boolean };
    /** our own ads: between two games (with the same pace, or when the platform has none to show), in the menu of the figures */
    "own-ads"?: { between: boolean; menu: boolean; every: number; minutes: number };
    codes?: Record<string, never>;
  };
}

export interface OwnAd {
  id: string;
  places: ("between" | "menu")[];
  title: Words2;
  text: Words2;
  button: Words2;
  link: string;
  /** a data: address, so no other site is asked for it */
  picture?: string;
  /** first and last day, yyyy-mm-dd */
  from?: string;
  to?: string;
  /** how often against the others: 1 when missing */
  weight?: number;
}
/** What a code gives. `percent` is a discount where things are sold: `link` is the page that has it. */
export interface Gift { noAds?: boolean; bundles?: string[]; percent?: number; link?: string }
/** The code itself is not here, only its SHA-256 (codes.ts): the file is public. */
export interface Code { hash: string; gives: Gift; from?: string; to?: string }
export interface Bundle {
  id: string;
  name: Words2;
  /** locked: its figures are seen in the menu, and played with a code that gives the bundle */
  access: "free" | "locked";
  /** where it is sold */
  shop?: string;
  /** code as in the address of a figure (figures.ts) */
  figures: { code: string; title: string }[];
}
/** The levels of the base game: these and no others, free for everyone. The ones of the bundles come on top. */
export interface Base { figures: { code: string; title: string }[] }
/** Where the game is played: the browser of a computer or a tablet, a phone with Android, an iPhone. */
export type DeviceKind = "web" | "android" | "ios";
/** How the game is at first on one of them. The names are those of the same page in the editor of PairOrBoom, where there is one. */
export interface Device {
  /** how the pieces are moved, for who has not chosen: one of CONTROLS (app/settings.ts); empty: as in the profile of the game */
  steer: string;
  /** landscape: the phone is kept so, which a browser grants only in full screen; free: as it is held */
  hold: "landscape" | "free";
  /** size of the logo, in percent */
  title: number;
  /** size of the figure when the game opens, in percent */
  figure: number;
  /** full screen from the first touch */
  full: boolean;
  /** tells how to have the game without the address bar */
  tip: boolean;
}
/** base: missing, all the levels the game has. devices: one that is missing is as always. */
export interface Offers { schemaVersion: 1; gameId: string; devices?: Partial<Record<DeviceKind, Device>>; ownAds: OwnAd[]; codes: Code[]; base?: Base; bundles: Bundle[] }

/** What the SDK of a platform can do for the game; host.js gives it. A host never throws and always answers. */
export interface Host {
  readonly capabilities: Readonly<{ midgameAds: boolean; rewardedAds: boolean }>;
  /** the game can be played */
  ready(): Promise<void>;
  gameplayStart(): void;
  gameplayStop(): void;
  showMidgameAd(): Promise<"shown" | "unavailable">;
  showRewardedAd(): Promise<"rewarded" | "unavailable" | "cancelled">;
}

export interface Distribution { config: Config; offers: Offers; host: Host | null }
