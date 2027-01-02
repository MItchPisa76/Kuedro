// The plugins of the game, in the order of ⚙. To add one: its `Plugin` here and its settings, with their defaults, in
// SETTINGS (app/settings.ts); what it does in the game is a module of app/ that reads those settings.
// A new animal goes in visitors/index.ts instead, and comes here by itself.
import type { Plugin } from "./plugin.js";
import { STICKS } from "./sticks.js";
import { msg } from "./i18n.js";
import { VISITOR, modeChoices, type VisitorPlugin } from "./visitor.js";
import { VISITORS } from "./visitors/index.js";

/** The options every visitor has. */
const visitorPlugin = (p: VisitorPlugin): Plugin => ({
  id: p.id, name: p.name, icon: p.icon, about: p.about, on: p.settings.on,
  rows: [
    { kind: "range", key: p.settings.after, label: msg("Arriva dopo"), aria: msg("{name}: secondi senza mosse prima che arrivi"), ...VISITOR.after, step: 30, unit: "s" },
    { kind: "choice", key: p.settings.mode, label: msg("Che cosa fa"), choices: modeChoices(p) },
    { kind: "toggle", key: p.settings.stays, label: msg("Poi resta nei paraggi"), title: msg("Si ferma vicino alla figura, si lava e riposa; se lo lasci stare gioca con i pezzi fuori, uno alla volta: li allontana e li ripone nel vassoio. No: se ne va") },
    { kind: "toggle", key: p.settings.permanent, label: msg("Danni permanenti anche se lo scacci"), title: msg("Sì: se lo scacci i pezzi restano dove li ha messi. No: se lo tocchi scappa e la figura torna com'era") },
  ],
});

export const PLUGINS: Plugin[] = [...VISITORS.map(visitorPlugin), STICKS];
