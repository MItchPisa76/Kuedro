// The languages of the game, in the order of the menu at the top right (app/language.ts). To add one: its file in lang/ (a copy of
// en.ts, translated), its flag in textures/flags/ and its line here. To take one away: its line.

export interface Language {
  id: string;
  /** as its speakers write it */
  name: string;
  /** for numbers and dates */
  locale: string;
  flag: string;
  /** the file with its words; none: Italian, the language the texts are written in */
  words?: () => URL;
}
export const LANGUAGES: readonly Language[] = [
  { id: "it", name: "Italiano", locale: "it-IT", flag: "textures/flags/it.svg" },
  { id: "en", name: "English", locale: "en-GB", flag: "textures/flags/gb.svg", words: () => new URL("./lang/en.js", import.meta.url) },
  { id: "fr", name: "Français", locale: "fr-FR", flag: "textures/flags/fr.svg", words: () => new URL("./lang/fr.js", import.meta.url) },
  { id: "de", name: "Deutsch", locale: "de-DE", flag: "textures/flags/de.svg", words: () => new URL("./lang/de.js", import.meta.url) },
  { id: "es", name: "Español", locale: "es-ES", flag: "textures/flags/es.svg", words: () => new URL("./lang/es.js", import.meta.url) },
  { id: "zh", name: "中文", locale: "zh-CN", flag: "textures/flags/cn.svg", words: () => new URL("./lang/zh.js", import.meta.url) },
  { id: "ko", name: "한국어", locale: "ko-KR", flag: "textures/flags/kr.svg", words: () => new URL("./lang/ko.js", import.meta.url) },
];
