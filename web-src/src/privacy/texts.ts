// The words of the page «Privacy e cookie», by language. Each file of this folder has the same parts as it.ts, the first one written:
// change them all together (tests/privacy.test.mjs checks that they have the same shape and the same links).
import { CONTROLLER, type Group } from "./facts.js";
import it from "./it.js";
import en from "./en.js";
import fr from "./fr.js";
import de from "./de.js";
import es from "./es.js";
import zh from "./zh.js";
import ko from "./ko.js";

/** In the texts: [words](name of LINKS), {controller}. */
export interface PrivacyText {
  title: string;
  back: string;
  language: string;
  updated: string;
  short: { title: string; lines: string[] };
  controller: { title: string; lines: string[] };
  browser: {
    title: string; lines: string[];
    head: { what: string; why: string; until: string };
    rows: Record<Group, { what: string; why: string; until: string }>;
  };
  clear: { ask: string; warn: string; yes: string; no: string; done: string };
  /** Google Analytics, only where it is on (analytics.ts): `short` takes the place of the first line of «In breve» */
  stats: { short: string; title: string; lines: string[]; yes: string; no: string; accept: string; refuse: string };
  /** servers, reserved pages, legal basis, rights, other sites */
  parts: { title: string; lines: string[] }[];
}
export const TEXTS: Record<string, PrivacyText> = { it, en, fr, de, es, zh, ko };

export type Piece = string | { text: string; link: string };
/** A line cut into plain words and links, with who answers for the data filled in. */
export function piecesOf(line: string): Piece[] {
  return line.replaceAll("{controller}", CONTROLLER.name).replaceAll("{contact}", CONTROLLER.contact).split(/(\[[^\]]+\]\(\w+\))/).filter(Boolean).map((part) => {
    const [, text, link] = /^\[([^\]]+)\]\((\w+)\)$/.exec(part) ?? [];
    return link ? { text, link } : part;
  });
}
