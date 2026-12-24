// The light of a scene: one intensity and one colour for all its lamps together, so the balance between
// them (and so the shadows and the wood) stays the one each scene was made with. Used by the game and the viewers.
import * as THREE from "../vendor/three.module.min.js";
import { parseColor, colorHex } from "./material.js";

/** The intensity, in % of the scene's own light. */
export const LIGHT = { min: 20, max: 200, normal: 100 } as const;
/** The colour that leaves the light as it is. */
export const WHITE = "#ffffff";

/** An intensity from a slider, the address or a profile, brought within its limits. */
export function lightLevel(v: unknown): number {
  const n = Number(v);
  return v !== null && v !== "" && Number.isFinite(n) ? Math.min(LIGHT.max, Math.max(LIGHT.min, Math.round(n))) : LIGHT.normal;
}
/** A light colour as "#rrggbb"; white if it is not a colour. */
export function lightColor(v: string | null | undefined): string {
  const c = parseColor(v);
  return c ? colorHex(c) : WHITE;
}

/** The lamps of one or more scenes; returns set(level, colour), which scales and tints them from how they are now. */
export function lighting(lamps: THREE.Light[]) {
  const own = lamps.map((lamp) => ({
    lamp, intensity: lamp.intensity, color: lamp.color.clone(),
    ground: (lamp as THREE.HemisphereLight).groundColor?.clone() as THREE.Color | undefined,
  }));
  return (level: number, color: string) => {
    const tint = new THREE.Color(lightColor(color));
    for (const { lamp, intensity, color: c, ground } of own) {
      lamp.intensity = intensity * level / LIGHT.normal;
      lamp.color.copy(c).multiply(tint);
      if (ground) (lamp as THREE.HemisphereLight).groundColor.copy(ground).multiply(tint);
    }
  };
}
