// The visitors: animals that come when the player makes no move for a while and play tricks on the figure. Each one is
// a plugin in a folder of its own here (VisitorPlugin in ../visitor.ts). To add one: its folder (index.ts, its body, its
// modes), its name in VISITORS and its settings with their defaults in SETTINGS
// (app/settings.ts). It goes into PLUGINS (../plugins.ts) by itself: its section in ⚙ (app/plugins-panel.ts) and its place in the profiles come from there.
import type { VisitorPlugin } from "../visitor.js";
import { cat } from "./cat/index.js";

export const VISITORS: VisitorPlugin[] = [cat];
