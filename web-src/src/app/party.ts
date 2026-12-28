// The party when the figure is finished.
import { celebrate, type Surprise } from "../celebrate.js";
import { t } from "./language.js";
import { ui } from "./ui.js";

// celebration: the figure finished (js/celebrate.js draws the fireworks, the pieces do the surprise)
/** The party going on: { surprise, start, seconds }, or null. */
export let party: { surprise: Surprise; start: number; seconds: number; stop: () => void } | null = null;
/** Seconds since the party started, or null when there is none. */
export function partyTime() {
  if (!party) return null;
  const s = (performance.now() - party.start) / 1000;
  if (s < party.seconds) return s;
  party = null;
  return null;
}
export function startParty() {
  const c = celebrate(document.body, 6);
  party = { surprise: c.surprise, start: performance.now(), seconds: c.seconds, stop: c.stop };
  ui.solvedCheer.textContent = t(c.message);
}
export function stopParty() {
  if (party) party.stop();
  party = null;
  ui.solvedCheer.textContent = "";
}
