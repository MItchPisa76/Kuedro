// The visitors: animals that come when the player makes no move for a while and play tricks on the figure. Each one is
// a plugin in a folder of its own here (VisitorPlugin in ../visitor.ts). To add one: its folder (index.ts, its body, its
// modes), its name in VISITORS, its settings in SETTINGS (app/settings.ts) and their rows in ⚙ (index.html, app/settings-panel.ts).
import type { VisitorPlugin } from "../visitor.js";
import { cat } from "./cat/index.js";

export const VISITORS: VisitorPlugin[] = [cat];
