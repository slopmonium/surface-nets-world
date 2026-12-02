// Props, glow and smoke that belong to the biome landmarks.
import { Biome } from '../terrain/biomes';
import type { Landmark } from '../sites/landmarks';
import { Glow, Prop } from './kinds';
import { CRYST } from './palettes';
import { prop } from './records';

export function landmarkProps(lm: Landmark, out: number[], glow: number[], smoke: number[], L: number, inCol: (x: number, z: number) => boolean): void {
  if (!inCol(lm.x, lm.z)) return;
  const g = lm.g;
  if (lm.type === Biome.Taiga && L <= 4) smoke.push(lm.x, g + 13.5, lm.z, 1.2);                          // longhouse hearth
  if (lm.type === Biome.Ash && L <= 4) smoke.push(lm.x, g + 34, lm.z, 1.6);                              // spire brazier
  if (L > 2) return;
  if (lm.type === Biome.Fae) {                                                                           // shrine crystal
    prop(out, Prop.Crystal, lm.x, g + 2.5, lm.z, 3.4, 0.3, [0.56, 0.92, 1.0]);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; prop(out, Prop.Crystal, lm.x + Math.cos(a) * 3.2, g + 1.5, lm.z + Math.sin(a) * 3.2, 0.9, a, CRYST[k % 3]); }
    for (let k = 0; k < 4; k++) glow.push(lm.x, g + 4 + k * 2, lm.z, Glow.Mote);
  }
  if (lm.type === Biome.Blossom) for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]])            // pagoda lanterns
    prop(out, Prop.StoneLantern, lm.x + sx * 7.6, g + 0.5, lm.z + sz * 7.6, 1.3, 0.785, [1.0, 0.78, 0.42]);
  if (lm.type === Biome.Ash) {                                                                           // brazier fire
    prop(out, Prop.Campfire, lm.x, g + 32.5, lm.z, 1.8, 0, [0.20, 0.18, 0.18]);
    prop(out, Prop.Flames, lm.x, g + 32.6, lm.z, 2.8, 0, [1.0, 0.5, 0.14]);
    glow.push(lm.x, g + 33, lm.z, Glow.Ember);
  }
}
