// Plants of the non-temperate biomes, one candidate per 5-block grid cell: cacti, palms round the oases, giant
// mushrooms and crystals, snowy pines and ice spires, cherry trees and bamboo, charred trees and obsidian.
import { WATER } from '../core/constants';
import { fbm2, smooth, vnoise } from '../core/noise';
import { Biome } from '../terrain/biomes';
import { oasisFor } from '../terrain/features';
import { ground, height } from '../surface';
import { Glow, Prop } from './kinds';
import { AZALEA, CAPS, CHERRY, CRYST, FAE_TREE } from './palettes';
import { prop } from './records';

/** `roll`, `pick` and `sc` are the cell's random numbers: whether, which, and how big. */
export function plantBiome(b: number, x: number, z: number, roll: number, pick: number, sc: number, out: number[], glow: number[]): void {
  if (roll > 0.6) return;
  const h = height(x, z);
  if (h < WATER + 0.8) return;
  const dx = height(x + 1.5, z) - h, dz = height(x, z + 1.5) - h, slope = dx * dx + dz * dz;
  const rot = sc * 6.283 + pick * 3;
  if (b === Biome.Dunes) {
    const o = oasisFor(x, z), od = o ? Math.hypot(x - o.x, z - o.z) / o.R : 9;
    if (od < 2.4) {
      if (roll < 0.42 && slope < 1.8) prop(out, Prop.Palm, x, ground(x, z) - 0.3, z, 0.9 + 0.5 * sc, rot, [0.30, 0.56, 0.24]);
      else if (roll < 0.55) prop(out, Prop.Shrub, x, ground(x, z) - 0.2, z, 0.8 + 0.6 * sc, rot, [0.36, 0.56, 0.26]);
      return;
    }
    if (slope > 1.2) return;
    if (roll < 0.016) prop(out, Prop.Cactus, x, ground(x, z) - 0.3, z, 0.8 + 0.7 * sc, rot, [0.30, 0.52, 0.30]);
    else if (roll < 0.04) prop(out, Prop.Shrub, x, ground(x, z) - 0.2, z, 0.6 + 0.5 * sc, rot, [0.62, 0.55, 0.32]);
    else if (roll < 0.046) prop(out, Prop.StandingStone, x, ground(x, z) - 0.6, z, 0.6 + 0.9 * sc, rot, [0.80, 0.60, 0.42]);
  } else if (b === Biome.Fae) {
    if (slope > 2) return;
    const fm = smooth(0.42, 0.58, fbm2(x / 220 + 5, z / 220 - 2, 2));
    if (roll < 0.02 + 0.28 * fm) {
      if (pick < 0.13) {
        const y = ground(x, z) - 0.3;
        prop(out, Prop.GiantMushroom, x, y, z, 0.6 + 0.9 * sc * sc, rot, CAPS[Math.floor(pick * 30) % 4]);
        if (sc > 0.6) glow.push(x, y + 3, z, Glow.Mote);
      } else prop(out, Prop.Broadleaf, x, ground(x, z) - 0.4, z, 0.9 + 0.6 * sc, rot, FAE_TREE[Math.floor(pick * 4) % 4]);
    } else if (roll < 0.032 + 0.28 * fm) prop(out, Prop.Crystal, x, ground(x, z) - 0.4, z, 0.5 + 0.9 * sc, rot, CRYST[Math.floor(pick * 3) % 3]);
  } else if (b === Biome.Taiga) {
    if (slope > 1.8) return;
    const tf = smooth(0.4, 0.54, fbm2(x / 260 + 9, z / 260 + 4, 3)), ice = smooth(0.64, 0.72, vnoise(x / 300 - 4, z / 300 + 6));
    if (roll < 0.03 + 0.55 * tf && h < 220) prop(out, Prop.SnowyPine, x, ground(x, z) - 0.4, z, 1.0 + 0.7 * sc, rot, [0.12, 0.30, 0.24]);
    else if (roll < 0.16 * ice) prop(out, Prop.IceSpire, x, ground(x, z) - 0.8, z, 0.7 + 1.6 * sc, rot, [0.74, 0.90, 1.0]);
    else if (roll < 0.03 + 0.55 * tf + 0.008) prop(out, Prop.StandingStone, x, ground(x, z) - 0.6, z, 0.5 + 0.6 * sc, rot, [0.82, 0.86, 0.92]);
  } else if (b === Biome.Blossom) {
    const bm = smooth(0.68, 0.74, vnoise(x / 180 + 2, z / 180 - 8));
    if (bm > 0 && roll < 0.4 * bm && slope < 2.5) prop(out, Prop.Bamboo, x, ground(x, z) - 0.3, z, 1.0 + 0.4 * sc, rot, [0.40, 0.60, 0.26]);
    else if (slope > 1.4) return;
    else if (roll < 0.11) prop(out, Prop.CherryTree, x, ground(x, z) - 0.4, z, 1.25 + 0.75 * sc, rot, CHERRY[Math.floor(pick * 3) % 3]);
    else if (roll < 0.14) prop(out, Prop.Shrub, x, ground(x, z) - 0.2, z, 0.6 + 0.5 * sc, rot, AZALEA[Math.floor(pick * 3) % 3]);
  } else if (b === Biome.Ash) {
    if (slope > 2.2) return;
    if (roll < 0.018) prop(out, Prop.CharredTree, x, ground(x, z) - 0.4, z, 0.8 + 0.7 * sc, rot, [0.14, 0.12, 0.11]);
    else if (roll < 0.045) prop(out, Prop.ObsidianSpike, x, ground(x, z) - 0.6, z, 0.6 + 1.4 * sc, rot, [0.10, 0.08, 0.13]);
    else if (roll < 0.06 && Math.abs(fbm2(x / 90 + 3.3, z / 90 - 1.1, 3) - 0.5) < 0.02) glow.push(x, ground(x, z) + 0.5, z, Glow.Ember);   // embers off the cracks
  }
}
