// The colours chosen piece by piece in viewer.html: they win over «Colori» (the pieces' own colours or
// one for all). In the address: ?piececolors=X-ff0000,J-2050c0. Tested in tests/piece-colors.test.mjs.
import { parseColor, colorHex } from "./material.js";
import type { RGB } from "./game.js";

const KEY = "kuedro.viewer.piececolors";

/** "X-ff0000,J-2050c0" -> piece name -> colour; what cannot be read is left out. */
export function parsePieceColors(text: string | null | undefined): Map<string, RGB> {
  const out = new Map<string, RGB>();
  for (const part of (text ?? "").split(",")) {
    const [name, hex] = part.trim().split("-");
    const color = parseColor(hex);
    if (name && color) out.set(name, color);
  }
  return out;
}

/** The other way round: the text for the address, "" without colours. */
export const formatPieceColors = (colors: Map<string, RGB>): string =>
  [...colors].map(([name, c]) => `${name}-${colorHex(c).slice(1)}`).join(",");

/**
 * The colours chosen, kept in this browser. As for `color` (colorChoice in view3d.ts), an address that
 * gives the colours wins and is not kept: a shared link shows the same to everybody.
 */
export class PieceColors {
  private colors: Map<string, RGB>;
  private readonly keep: boolean;

  constructor(address: URLSearchParams) {
    this.keep = !address.has("piececolors") && !address.has("color");
    let text = address.get("piececolors");
    if (this.keep) try { text = localStorage.getItem(KEY); } catch { /* nothing kept */ }
    this.colors = parsePieceColors(text);
  }

  get(name: string): RGB | undefined { return this.colors.get(name); }
  get any(): boolean { return this.colors.size > 0; }
  /** As the address writes them. */
  param(): string { return formatPieceColors(this.colors); }
  set(name: string, color: RGB) { this.colors.set(name, color); this.save(); }
  clear() { this.colors.clear(); this.save(); }

  private save() {
    if (this.keep) try { localStorage.setItem(KEY, this.param()); } catch { /* not kept */ }
  }
}
