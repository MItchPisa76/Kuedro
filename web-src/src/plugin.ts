// What a plugin is for ⚙ and the profiles: a name, a switch and some options, each one a setting. The section in ⚙
// (app/plugins-panel.ts), the values allowed and the limits (app/settings.ts) are all made from this. No page here.
// The texts are in Italian, marked with msg(): they are translated when shown.

/** An option: a number on a slider, one of a few choices, or yes / no. `key` is its setting. */
export type PluginRow =
  | { kind: "range"; key: string; label: string; /** read aloud; {name} is the plugin's */ aria: string; min: number; max: number; step: number; unit: string }
  | { kind: "choice"; key: string; label: string; choices: readonly { id: string; label: string; title?: string }[] }
  | { kind: "toggle"; key: string; label: string; title: string };

export interface Plugin {
  id: string;
  name: string;
  icon: string;
  /** what it does, in a sentence */
  about: string;
  /** the setting that switches it on */
  on: string;
  rows: PluginRow[];
  /** only where there is a touch screen: elsewhere it does nothing and ⚙ does not show it (the admin version does) */
  touch?: boolean;
}
