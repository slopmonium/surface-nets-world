// Towers on hilltops, some ruined and crenellated, some with tiled roofs.
import { WATER } from '../core/constants';
import { cellCache, hash2 } from '../core/noise';
import { Biome, biomeWeight } from '../terrain/biomes';
import { height } from '../surface';
import { nearTown } from '../towns/registry';

const TG = 260;

export interface Tower { x: number; z: number; hw: number; base: number; top: number; roof: number }

export const towerAt = cellCache<Tower | null>((gx, gz) => {
  if (hash2(gx * 3 + 1, gz * 5 + 2) >= 0.5) return null;
  let best: { x: number; z: number; h: number } | null = null;
  for (let c = 0; c < 6; c++) {
    const x = gx * TG + 40 + Math.floor(hash2(gx + c * 7, gz + 17) * (TG - 80));
    const z = gz * TG + 40 + Math.floor(hash2(gx + 23, gz + c * 5) * (TG - 80));
    const h = height(x, z);
    if (!best || h > best.h) best = { x, z, h };
  }
  const b = best!;
  if (!(b.h > WATER + 5 && b.h < 240 && biomeWeight(b.x, b.z, Biome.Temperate) > 0.85 && !nearTown(b.x, b.z, 150))) return null;
  const hw = 3 + Math.floor(hash2(gx + 5, gz + 9) * 3);
  let lo = Infinity;
  for (const [dx, dz] of [[0, 0], [-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) lo = Math.min(lo, height(b.x + dx, b.z + dz));
  const roofed = hash2(gx + 61, gz + 29) < 0.65;
  return {
    x: b.x, z: b.z, hw, base: Math.floor(lo) - 8,
    top: Math.floor(lo) + 13 + Math.floor(hash2(gx + 41, gz + 3) * 16),
    roof: roofed ? (hash2(gx + 5, gz + 71) < 0.55 ? 3 : 4) : 0
  };
});

export const towerTop = (t: Tower): number => t.top + (t.roof ? t.hw + 2 : 1);

/** Towers whose footprint, widened by inf, overlaps an area. */
export function towersNear(x0: number, z0: number, x1: number, z1: number, inf: number): Tower[] {
  const out: Tower[] = [], m = 10 + inf;
  for (let gx = Math.floor((x0 - m) / TG); gx <= Math.floor((x1 + m) / TG); gx++)
    for (let gz = Math.floor((z0 - m) / TG); gz <= Math.floor((z1 + m) / TG); gz++) {
      const t = towerAt(gx, gz), r = t ? t.hw + 2 + inf : 0;
      if (t && t.x + r >= x0 && t.x - r <= x1 && t.z + r >= z0 && t.z - r <= z1) out.push(t);
    }
  return out;
}

/** Material of the tower block touching a sample's footprint (half-size `inf`), or 0. */
export function towerVox(t: Tower, x: number, y: number, z: number, inf: number): number {
  const m = Math.max(Math.abs(x - t.x), Math.abs(z - t.z));
  if (m > t.hw + 1 + inf || y < t.base - inf || y > towerTop(t) + inf) return 0;
  if (y > t.top + inf) {
    if (t.roof) return m <= t.hw + 1 - (y - t.top - 1) + inf ? t.roof : 0;   // stepped pyramid roof
    if (m > t.hw + inf || m + inf < t.hw) return 0;
    return inf > 0 || ((x + z) & 1) === 0 ? 2 : 0;                         // crenellations
  }
  if (m > t.hw + inf || m + inf <= t.hw - 1) return 0;                      // outside, or hollow inside
  if (inf === 0 && y >= t.top - 5 && y <= t.top - 3 && Math.min(Math.abs(x - t.x), Math.abs(z - t.z)) === 0) return 0;
  return 2;
}
