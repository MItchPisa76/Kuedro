// What the page «Privacy e cookie» (privacy.html) is about, the same in every language: who answers for the site, what the game
// keeps in the browser, the addresses it links. The words are in the files beside this one, one for each language (texts.ts).
// Something new kept in the browser goes in KEPT, or tests/privacy.test.mjs fails. When what the page says changes: UPDATED too.

/** Who answers for the data (GDPR, art. 13): the name and how to write to them. The only place to change. */
export const CONTROLLER = { name: "Giorgio Giorgi", contact: "giorgiogiorgi1@gmail.com", href: "mailto:giorgiogiorgi1@gmail.com" };

/** The day of the last change of what the page says. */
export const UPDATED = "2027-01-02";

/** The groups of the table, and the keys of each one: whole, or the start of them when they end with "." or "@". */
export const KEPT = {
  /** choices of the player */
  choices: ["kuedro.lang", "kuedro.settings", "kuedro.controls", "kuedro.color.", "kuedro.goal", "kuedro.tag", "kuedro.zoomUsed",
    "kuedro.challenge.", "kuedro.viewer.color", "kuedro.viewer.piececolors", "kuedro.collect", "kuedro.watchEvery", "kuedro.stats.consent", "kuedro.codes"],
  /** the game going on, in this tab only (sessionStorage) */
  game: ["kuedro.session.", "kuedro.menu", "kuedro.ads"],
  /** what the player made */
  figures: ["kuedro.figures", "kuedro.build.draft", "kuedro.image."],
  /** the last answers of the server */
  copies: ["kuedro.counts", "kuedro.tags", "kuedro.profiles.db", "kuedro.difficulty"],
  /** the reserved pages */
  reserved: ["kuedro.auth@", "kuedro.auth.open@", "kuedro.profiles", "kuedro.admin.imported"],
} as const;
export type Group = keyof typeof KEPT;
export const GROUPS = Object.keys(KEPT) as Group[];
/** Every key of the game starts so: other sites at the same address (github.io) keep theirs. */
export const PREFIX = "kuedro.";

/** The links in the texts, written [words](name). */
export const LINKS: Record<string, string> = {
  controller: CONTROLLER.href,
  github: "https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement",
  google: "https://policies.google.com/privacy",
  meta: "https://www.facebook.com/privacy/policy",
  garante: "https://www.garanteprivacy.it",
  authorities: "https://www.edpb.europa.eu/about-edpb/about-edpb/members_en",
};
