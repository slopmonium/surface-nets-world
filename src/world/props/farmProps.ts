// A farm's props in a column: crops in rows (close up only), fences round the fields, haystacks behind the house.
import { hash2 } from '../core/noise';
import { ground } from '../surface';
import type { Farm } from '../sites/farms';
import { Prop } from './kinds';
import { CROP_TINT } from './palettes';
import { prop } from './records';

/** The column spans [x0, x1) x [z0, z1). */
export function farmProps(f: Farm, out: number[], L: number, x0: number, z0: number, x1: number, z1: number, inCol: (x: number, z: number) => boolean): void {
  for (const r of f.fields) {
    if (r.x1 < x0 - 2 || r.x0 >= x1 + 2 || r.z1 < z0 - 2 || r.z0 >= z1 + 2) continue;
    if (L <= 1 && r.crop < 5) {                       // crops in rows, close up only
      const T = CROP_TINT[r.crop], kind = r.crop === 4 ? Prop.Pumpkin : Prop.CropTuft, stepA = kind === Prop.Pumpkin ? 2.4 : 1.15;
      const b0 = r.rowsAlongX ? r.z0 : r.x0, b1 = r.rowsAlongX ? r.z1 : r.x1, a0 = r.rowsAlongX ? r.x0 : r.z0, a1 = r.rowsAlongX ? r.x1 : r.z1;
      for (let b = Math.ceil(b0 / 2) * 2 + 0.5; b < b1; b += 2)
        for (let a = a0 + 0.7; a < a1 - 0.4; a += stepA) {
          const jit = hash2(Math.floor(a * 7), Math.floor(b * 7)) - 0.5;
          const x = r.rowsAlongX ? a + jit * 0.3 : b + jit * 0.2, z = r.rowsAlongX ? b + jit * 0.2 : a + jit * 0.3;
          if (!inCol(x, z)) continue;
          prop(out, kind, x, ground(x, z) - 0.1, z, T[3] * (0.85 + 0.3 * (jit + 0.5)), jit * 9, T);
        }
    }
    if (r.fence) {                                    // fence segments, 2 blocks each, around the field
      const ex0 = r.x0 - 0.6, ex1 = r.x1 + 0.6, ez0 = r.z0 - 0.6, ez1 = r.z1 + 0.6;
      for (const [sx, sz, dx, dz, len] of [[ex0, ez0, 1, 0, ex1 - ex0], [ex1, ez0, 0, 1, ez1 - ez0], [ex1, ez1, -1, 0, ex1 - ex0], [ex0, ez1, 0, -1, ez1 - ez0]])
        for (let d = 0; d < len - 0.5; d += 2) {
          const x = sx + dx * d, z = sz + dz * d;
          if (inCol(x, z)) prop(out, Prop.Fence, x, ground(x, z) - 0.05, z, 1, Math.atan2(dz, dx), [1, 1, 1]);
        }
    }
  }
  const h = f.house;
  if (inCol(h.x, h.z)) for (let k = 0; k < 3; k++) {  // haystacks behind the house
    const off = (k - 1) * 3.2, side = (h.alongX ? h.hzw : h.hxw) + 4;
    const x = h.x + (h.alongX ? off : side), z = h.z + (h.alongX ? side : off);
    prop(out, Prop.Haystack, x, ground(x, z) - 0.2, z, 0.85 + 0.3 * hash2(k, h.x), k * 1.7, [0.86, 0.70, 0.34]);
  }
}
