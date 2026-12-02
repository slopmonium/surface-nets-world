// Standing-stone rings on hilltops.
import { WATER } from '../core/constants';
import { cellCache, hash2 } from '../core/noise';
import { Biome, biomeW } from '../terrain/biomes';
import { height } from '../surface';
import { nearTown } from '../towns/registry';
import { fieldAt } from './farms';
import { landmarkFor } from './landmarks';

export const RING_GRID = 640;
const SG = RING_GRID;

export interface StoneRing { x: number; z: number; n: number; R: number; rot: number }

export const ringAt = cellCache<StoneRing | null>((gx, gz) => {
  if (hash2(gx * 19 + 1, gz * 23 + 9) >= 0.45) return null;
  let best: { x: number; z: number; h: number } | null = null;
  for (let k = 0; k < 6; k++) {
    const x = gx * SG + 60 + hash2(gx + k * 7, gz + 3) * (SG - 120), z = gz * SG + 60 + hash2(gx + 5, gz + k * 11) * (SG - 120);
    const h = height(x, z);
    if (h < WATER + 8 || h > 175 || fieldAt(x, z) || !([Biome.Temperate, Biome.Taiga] as number[]).includes(biomeW(x, z).b1) || landmarkFor(x, z) || nearTown(x, z, 150)) continue;
    if (Math.abs(height(x + 6, z) - h) + Math.abs(height(x, z + 6) - h) > 3) continue;
    if (!best || h > best.h) best = { x, z, h };
  }
  return best ? { x: best.x, z: best.z, n: 7 + Math.floor(hash2(gx + 2, gz + 8) * 4), R: 6 + hash2(gx + 8, gz + 2) * 3, rot: hash2(gx, gz) * 6.28 } : null;
});
