// What goes with this copy of the game, if it is a distributed one (../distribution/contract.ts), and what the codes used here give.
import { loadDistribution } from "../distribution/load.js?v=6d8dc57471";
import { giftsOf } from "../distribution/offers.js?v=6d8dc57471";
export const { config, offers, host } = await loadDistribution(document.documentElement.getAttribute("data-distribution"));
const KEY = "kuedro.codes";
function readUsed() {
    try {
        const list = JSON.parse(localStorage.getItem(KEY) || "[]");
        return Array.isArray(list) ? list.filter((h) => typeof h === "string") : [];
    }
    catch {
        return [];
    }
}
let used = readUsed();
export let gifts = giftsOf(offers, used);
/** A good code: kept in this browser. */
export function useCode({ hash }) {
    used = [...new Set([...used, hash])];
    gifts = giftsOf(offers, used);
    try {
        localStorage.setItem(KEY, JSON.stringify(used));
    }
    catch { /* only until the page is left */ }
}
