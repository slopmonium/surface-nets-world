// The final ground: natural terrain with level pads under farm buildings and landmarks, and towns levelled
// within their walls (with a walled channel where a river runs through). Also the near-surface 3D noise
// that roughens it, so anything placed on the ground can match the meshed surface exactly.
import { WATER } from './core/constants';
import { vnoise3 } from './core/noise';
import { biomeNoiseAmp } from './terrain/biomes';
import { LANDMARK_GRID } from './terrain/features';
import { heightRaw } from './terrain/landforms';
import { FARM_GRID, farmAt } from './sites/farms';
import { landmarkAt } from './sites/landmarks';
import { padTo } from './sites/pad';
import { townFor, townMaskAt } from './towns/registry';
import { riverDistT, townMaskT } from './towns/town';

/** Ground height before the near-surface noise. */
export function height(x: number, z: number): number {
  let h = heightRaw(x, z);
  const f = farmAt(Math.floor(x / FARM_GRID), Math.floor(z / FARM_GRID));
  if (f) for (const p of f.pads) h = padTo(h, x, z, p, 8);
  const lm = landmarkAt(Math.floor(x / LANDMARK_GRID), Math.floor(z / LANDMARK_GRID));
  if (lm) h = padTo(h, x, z, lm.pad, 12);
  const tw = townFor(x, z);
  if (tw && x > tw.bx0 && x < tw.bx1 && z > tw.bz0 && z < tw.bz1) {
    const m = townMaskT(tw, x, z);
    if (m > 0) h += ((tw.river && riverDistT(tw, x, z) < tw.river.W - 0.5 ? WATER - 4 : tw.g + 0.25 * (h - tw.g)) - h) * m;   // a walled channel through river towns
  }
  return h;
}

/** Amplitude of the near-surface 3D noise: per biome, and calmed inside towns. */
export function noiseAmp(x: number, z: number): number {
  return biomeNoiseAmp(x, z) * (1 - townMaskAt(x, z));
}

/** The meshed surface height, including the near-surface 3D noise. */
export function ground(x: number, z: number): number {
  const h = height(x, z), amp = noiseAmp(x, z);
  let y = h;
  for (let it = 0; it < 4; it++) y = h - amp * (vnoise3(x / 22, y / 15, z / 22) - 0.5);
  return y;
}
