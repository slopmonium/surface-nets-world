// Plants on a fixed 5-block world grid, so the same ones appear at every level that has them: trees on the
// floating islands, the biome plants (dithered across borders so one mix fades into the next), and temperate
// forests that keep clear of fields, towns, towers, camps and stone rings.
import { WATER } from '../core/constants';
import { hash2, smooth, vnoise } from '../core/noise';
import { Biome, biomeW, forestMask, plainsMask } from '../terrain/biomes';
import { ground, height } from '../surface';
import { farmFor } from '../sites/farms';
import { islandR, islandTopY, type Island } from '../sites/islands';
import type { Landmark } from '../sites/landmarks';
import type { Tower } from '../sites/towers';
import type { Camp } from '../sites/camps';
import type { StoneRing } from '../sites/stoneRings';
import { townHouseAt, townMaskAt, townSurface, TownGround } from '../towns/registry';
import { plantBiome } from './biomePlants';
import { pushTree } from './records';

const TS = 5;

export interface PlantContext {
  islands: Island[]; landmarks: Landmark[]; towers: Tower[]; camps: Camp[]; rings: StoneRing[];
}

/** Plants of the grid cells whose point lies in [x0, x1) x [z0, z1). */
export function plantGrid(x0: number, z0: number, x1: number, z1: number, near: PlantContext, out: number[], glow: number[]): void {
  const inCol = (x: number, z: number) => x >= x0 && x < x1 && z >= z0 && z < z1;
  for (let gx = Math.floor(x0 / TS); gx <= Math.floor((x1 - 1) / TS); gx++)
    for (let gz = Math.floor(z0 / TS); gz <= Math.floor((z1 - 1) / TS); gz++) {
      const x = (gx + 0.1 + 0.8 * hash2(gx * 13 + 1, gz * 7 + 3)) * TS, z = (gz + 0.1 + 0.8 * hash2(gx * 5 + 9, gz * 11 + 2)) * TS;
      if (!inCol(x, z)) continue;
      const roll = hash2(gx * 31 + 7, gz * 17 + 5), pick = hash2(gx * 3 + 11, gz * 19 + 13), sc = hash2(gx * 23 + 2, gz * 29 + 8);
      for (const isl of near.islands) {
        if (x < isl.x0 || x > isl.x1 || z < isl.z0 || z > isl.z1) continue;
        const r = islandR(isl, x, z);
        if (r < 0.8 && roll < 0.3) pushTree(out, x, islandTopY(isl, x, z, r) - 0.4, z, sc, pick, false, true, 0.25);
      }
      const w = biomeW(x, z);
      let bio = w.b1;
      if (w.w2 > 0 && hash2(gx * 41 + 3, gz * 37 + 11) > w.w1) bio = w.b2;
      if (bio !== Biome.Temperate) {
        let blocked = false;
        for (const lm of near.landmarks) { const cl = lm.type === Biome.Dunes ? 4 : 12; if (x > lm.box.bx0 - cl && x < lm.box.bx1 + cl && z > lm.box.bz0 - cl && z < lm.box.bz1 + cl) blocked = true; }
        if (!blocked) plantBiome(bio, x, z, roll, pick, sc, out, glow);
        continue;
      }
      if (roll > 0.8) continue;
      const f = forestMask(x, z), p0 = 0.035 * (1 - 0.8 * plainsMask(x, z)) + 0.85 * f;
      if (roll > p0) continue;
      const h = height(x, z);
      if (h < WATER + 1.2 || roll > p0 * smooth(225, 175, h)) continue;
      const dx = height(x + 1.5, z) - h, dz = height(x, z + 1.5) - h;
      if (dx * dx + dz * dz > 1.7 || farmFor(x, z) || townMaskAt(x, z) > 0 || townSurface(x, z) === TownGround.CountryRoad || townHouseAt(x, z)) continue;
      let blocked = false;
      for (const t of near.towers) if (Math.abs(x - t.x) <= t.hw + 2 && Math.abs(z - t.z) <= t.hw + 2) blocked = true;
      for (const c of near.camps) if (Math.hypot(x - c.x, z - c.z) < 13) blocked = true;
      for (const r of near.rings) if (Math.hypot(x - r.x, z - r.z) < r.R + 3) blocked = true;
      if (blocked) continue;
      const pine = h > 118 + 45 * vnoise(x / 230, z / 230);
      const autumn = 0.04 + 0.4 * smooth(0.64, 0.76, vnoise(x / 420 + 4.4, z / 420 - 9.9));
      pushTree(out, x, ground(x, z) - 0.4, z, sc, pick, pine, f < 0.2, autumn);
    }
}
