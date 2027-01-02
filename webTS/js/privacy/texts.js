// The words of the page «Privacy e cookie», by language. Each file of this folder has the same parts as it.ts, the first one written:
// change them all together (tests/privacy.test.mjs checks that they have the same shape and the same links).
import { CONTROLLER } from "./facts.js?v=c40791fb63";
import it from "./it.js?v=c40791fb63";
import en from "./en.js?v=c40791fb63";
import fr from "./fr.js?v=c40791fb63";
import de from "./de.js?v=c40791fb63";
import es from "./es.js?v=c40791fb63";
import zh from "./zh.js?v=c40791fb63";
import ko from "./ko.js?v=c40791fb63";
export const TEXTS = { it, en, fr, de, es, zh, ko };
/** A line cut into plain words and links, with who answers for the data filled in. */
export function piecesOf(line) {
    return line.replaceAll("{controller}", CONTROLLER.name).replaceAll("{contact}", CONTROLLER.contact).split(/(\[[^\]]+\]\(\w+\))/).filter(Boolean).map((part) => {
        const [, text, link] = /^\[([^\]]+)\]\((\w+)\)$/.exec(part) ?? [];
        return link ? { text, link } : part;
    });
}
