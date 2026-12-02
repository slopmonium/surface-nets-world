// Floating islands: grassy tops, rocky undersides tapering to a point. They are part of the density field
// rather than block structures, so this module gives their signed distance.
import { cellCache, hash2, vnoise } from '../core/noise';
import { height } from '../surface';

const IG = 700;

export interface Island { x: number; z: number; R: number; Y: number; x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }

export const islandAt = cellCache<Island | null>((gx, gz) => {
  if (hash2(gx * 7 + 3, gz * 11 + 5) >= 0.45) return null;
  const x = gx * IG + 120 + hash2(gx + 3, gz + 7) * (IG - 240);
  const z = gz * IG + 120 + hash2(gx + 9, gz + 1) * (IG - 240);
  const R = 26 + hash2(gx + 13, gz + 17) * 42;
  const Y = Math.max(height(x, z) + 85, 150) + hash2(gx + 19, gz + 23) * 70;
  return { x, z, R, Y, x0: x - R * 1.4, x1: x + R * 1.4, z0: z - R * 1.4, z1: z + R * 1.4, y0: Y - R - 6, y1: Y + 12 };
});

export function islandsNear(x0: number, z0: number, x1: number, z1: number): Island[] {
  const out: Island[] = [];
  for (let gx = Math.floor((x0 - 100) / IG); gx <= Math.floor((x1 + 100) / IG); gx++)
    for (let gz = Math.floor((z0 - 100) / IG); gz <= Math.floor((z1 + 100) / IG); gz++) {
      const i = islandAt(gx, gz);
      if (i && i.x1 >= x0 && i.x0 <= x1 && i.z1 >= z0 && i.z0 <= z1) out.push(i);
    }
  return out;
}

/** Normalised distance from the island's axis, roughened at the rim. */
export const islandR = (isl: Island, x: number, z: number): number => Math.hypot(x - isl.x, z - isl.z) / isl.R + 0.3 * (vnoise(x / 28 + 50, z / 28 - 50) - 0.5);
/** Height of the island's grassy top over a column. */
export const islandTopY = (isl: Island, x: number, z: number, r: number): number => isl.Y + 6 * (1 - r * r) + 3 * vnoise(x / 17, z / 17);
/** Signed distance to the island, negative inside. */
export function islandDist(isl: Island, x: number, y: number, z: number): number {
  const r = islandR(isl, x, z);
  const top = islandTopY(isl, x, z, r);
  const bot = isl.Y - (isl.R * 0.95 * Math.pow(Math.max(0, 1 - r), 1.25) + 2);
  return Math.max(y - top, bot - y, (r - 1) * isl.R * 0.5);
}
