// A town's props in a column: trees in yards and gardens, market stalls, the recorded street life, moored
// boats, and banners in the town's colours.
import { WATER } from '../core/constants';
import { hash2 } from '../core/noise';
import { ground } from '../surface';
import type { Town } from '../towns/town';
import { PROP_STRIDE } from '../protocol';
import { Prop } from './kinds';
import { BOATS, HERALDRY, STALLS } from './palettes';
import { prop, pushTree } from './records';

export function townProps(t: Town, out: number[], inCol: (x: number, z: number) => boolean): void {
  const hc = HERALDRY[Math.floor(hash2(t.x, t.z) * HERALDRY.length)];
  for (let k = 0; k < t.trees.length; k += 4) {
    const x = t.trees[k], z = t.trees[k + 1];
    if (inCol(x, z)) pushTree(out, x, ground(x, z) - 0.3, z, t.trees[k + 2] - 0.6, t.trees[k + 3], false, false, 0.08);
  }
  for (let k = 0; k < t.stalls.length; k += 4) {
    const x = t.stalls[k], z = t.stalls[k + 1];
    if (inCol(x, z)) prop(out, Prop.MarketStall, x, ground(x, z) - 0.05, z, 1.1, t.stalls[k + 2], STALLS[t.stalls[k + 3]]);
  }
  const D = t.decor;
  for (let k = 0; k < D.length; k += PROP_STRIDE) if (inCol(D[k], D[k + 2])) for (let q = 0; q < PROP_STRIDE; q++) out.push(D[k + q]);
  for (let k = 0; k < t.boats.length; k += 4) {
    const x = t.boats[k], z = t.boats[k + 1];
    if (inCol(x, z)) prop(out, Prop.Boat, x, WATER + 0.05, z, 1, t.boats[k + 2], BOATS[t.boats[k + 3]]);
  }
  for (let k = 0; k < t.banners.length; k += 4) {
    const x = t.banners[k], z = t.banners[k + 2];
    if (inCol(x, z)) prop(out, Prop.Banner, x, t.banners[k + 1], z, t.banners[k + 3] ? 1.1 : 1.5, hash2(k, t.x) * 6.28, hc);
  }
}
