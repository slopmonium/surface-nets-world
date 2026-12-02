// Explorers' camps at forest edges and lakeshores.
import { WATER } from '../core/constants';
import { cellCache, hash2 } from '../core/noise';
import { Biome, biomeW, forestMask } from '../terrain/biomes';
import { ground, height } from '../surface';
import { nearTown } from '../towns/registry';
import { fieldAt } from './farms';
import { landmarkFor } from './landmarks';

export const CAMP_GRID = 380;
const CG = CAMP_GRID;
const TENTS: ReadonlyArray<readonly [number, number, number]> = [[0.88, 0.82, 0.68], [0.72, 0.22, 0.18], [0.20, 0.34, 0.62], [0.30, 0.48, 0.30]];

export interface Tent { x: number; z: number; rot: number; col: readonly [number, number, number] }
export interface Camp { x: number; z: number; y: number; tents: Tent[] }

export const campAt = cellCache<Camp | null>((gx, gz) => {
  if (hash2(gx * 11 + 5, gz * 7 + 19) >= 0.55) return null;
  let best: { x: number; z: number; score: number } | null = null;
  for (let k = 0; k < 6; k++) {
    const x = gx * CG + 30 + hash2(gx + k * 13, gz + 41) * (CG - 60), z = gz * CG + 30 + hash2(gx + 61, gz + k * 17) * (CG - 60);
    const h = height(x, z);
    if (h < WATER + 2 || h > 160 || fieldAt(x, z) || !([Biome.Temperate, Biome.Fae, Biome.Taiga] as number[]).includes(biomeW(x, z).b1) || landmarkFor(x, z) || nearTown(x, z, 150)) continue;
    if (Math.abs(height(x + 3, z) - h) + Math.abs(height(x, z + 3) - h) > 1.2) continue;
    const score = 1 - Math.abs(forestMask(x, z) - 0.4) + (h < WATER + 12 ? 0.3 : 0);
    if (!best || score > best.score) best = { x, z, score };
  }
  if (!best) return null;
  const tents: Tent[] = [], nT = 1 + Math.floor(hash2(gx + 3, gz + 3) * 3);
  for (let t = 0; t < nT; t++) {
    const a = hash2(gx + t, gz - t) * 6.28 + t * 2.1;
    tents.push({ x: best.x + Math.cos(a) * 7, z: best.z + Math.sin(a) * 7, rot: a, col: TENTS[Math.floor(hash2(gx - t, gz + t * 3) * TENTS.length)] });
  }
  return { x: best.x, z: best.z, y: ground(best.x, best.z), tents };
});
