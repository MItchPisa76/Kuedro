// The player's answer about the statistics (analytics.ts, and the times of play-times.ts): kept in the browser, asked again after six months.
const KEY = "kuedro.stats.consent";
export const CONSENT_DAYS = 180;
/** What a yes is about: to be raised when something more is sent, and who had said yes is asked again (a no stays a no). 2: also the times to the game's server. */
const ABOUT = 2;

export type Consent = "yes" | "no" | null;
/** null: never asked, or too long ago. */
export function readConsent(kept: string | null, now = Date.now()): Consent {
  const [, answer, about = 1, at] = /^(yes|no)(?:\.(\d+))?@(\d+)$/.exec(kept ?? "") ?? [];
  if (answer === "yes" && Number(about) < ABOUT) return null;
  return answer && now - Number(at) < CONSENT_DAYS * 864e5 ? (answer as Consent) : null;
}
export function consent(): Consent {
  try { return readConsent(localStorage.getItem(KEY)); } catch { return "no"; } // nothing can be kept: not asked at every page
}
export function keepConsent(answer: "yes" | "no") {
  try { localStorage.setItem(KEY, `${answer}.${ABOUT}@${Date.now()}`); } catch { /* not kept: consent() says no */ }
}
