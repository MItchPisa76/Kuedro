// The question about the statistics (#consent), at the first visit and again after six months; only where they are on (analytics.ts).
// Nothing of Google is loaded before a yes. Afterwards the answer is changed in «Privacy e cookie».
import { $ } from "../dom.js?v=0e8ad705a5";
import { answerStats, statsId } from "../analytics.js?v=0e8ad705a5";
import { consent } from "../consent.js?v=0e8ad705a5";
import { statsAgreed } from "./play-stats.js?v=0e8ad705a5";
const bar = $("consent");
function answer(yes) {
    bar.classList.add("hidden");
    answerStats(yes ? "yes" : "no");
    if (yes)
        statsAgreed();
}
$("consentYes").addEventListener("click", () => answer(true));
for (const id of ["consentNo", "consentClose"])
    $(id).addEventListener("click", () => answer(false)); // closed without an answer: a no
bar.addEventListener("keydown", (e) => e.stopPropagation()); // not a key for the game
if (statsId && consent() === null)
    bar.classList.remove("hidden");
