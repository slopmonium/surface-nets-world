// Farms on the plains: a patchwork of fields, a timber farmhouse, sometimes a windmill.
import { WATER } from '../core/constants';
import { cellCache, hash2 } from '../core/noise';
import { Biome, biomeWeight, plainsMask } from '../terrain/biomes';
import { baseHeight } from '../terrain/landforms';
import { nearTown } from '../towns/registry';
import type { Pad } from './pad';

export const FARM_GRID = 180;
const FG = FARM_GRID;

export interface Field { x0: number; x1: number; z0: number; z1: number; crop: number; rowsAlongX: boolean; fence: boolean }
export interface Farmhouse { x: number; z: number; hxw: number; hzw: number; alongX: boolean; g: number; roof: number; chx: number; chz: number; top: number }
export interface Windmill { x: number; z: number; g: number; fx: number; fz: number }
export interface Farm { fields: Field[]; house: Farmhouse; mill: Windmill | null; pads: Pad[]; x0: number; x1: number; z0: number; z1: number }

export const farmAt = cellCache<Farm | null>((gx, gz) => {
  const cx = Math.round(gx * FG + FG / 2 + (hash2(gx + 7, gz + 77) - 0.5) * 24);
  const cz = Math.round(gz * FG + FG / 2 + (hash2(gx + 71, gz + 7) - 0.5) * 24);
  if (!(hash2(gx * 17 + 3, gz * 13 + 7) < 0.8 && plainsMask(cx, cz) > 0.8 && biomeWeight(cx, cz, Biome.Temperate) > 0.97 && !nearTown(cx, cz, 190))) return null;
  let lo = Infinity, hi = -Infinity;
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
    const h = baseHeight(cx + i * 30, cz + j * 26);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  if (!(lo > WATER + 2.5 && hi - lo < 12)) return null;
  const swap = hash2(gx + 3, gz + 31) < 0.5;                     // long axis along z instead of x
  const FW = 24, FH = 16, GAP = 3, NCOL = 3, NROW = 2;
  const W = NCOL * FW + (NCOL - 1) * GAP, H = NROW * FH + (NROW - 1) * GAP;
  const toW = (a: number, b: number) => swap ? [cx + b, cz + a] : [cx + a, cz + b];
  const fields: Field[] = [];
  for (let i = 0, k = 0; i < NCOL; i++) for (let j = 0; j < NROW; j++, k++) {
    if (hash2(gx * 5 + k * 13, gz * 3 + k * 7) < 0.12) continue;     // left as meadow
    const a0 = -W / 2 + i * (FW + GAP), b0 = -H / 2 + j * (FH + GAP);
    const p = toW(a0, b0), q = toW(a0 + FW, b0 + FH);
    fields.push({
      x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]),
      crop: Math.floor(hash2(gx + k * 31, gz - k * 17) * 6), rowsAlongX: !swap, fence: hash2(gx + k, gz + 3 * k) < 0.55
    });
  }
  const hp = toW(-W / 2 - 11, Math.round((hash2(gx, gz + 5) - 0.5) * 12));
  const hx = Math.round(hp[0]), hz = Math.round(hp[1]);
  const g = Math.round(baseHeight(hx, hz));
  const house: Farmhouse = {
    x: hx, z: hz, hxw: swap ? 3 : 4, hzw: swap ? 4 : 3, alongX: !swap, g,
    roof: hash2(gx + 9, gz + 99) < 0.6 ? 6 : 3, chx: hx + (swap ? -1 : 3), chz: hz + (swap ? 3 : -1), top: g + 10
  };
  const pads: Pad[] = [{ x: hx, z: hz, hx: house.hxw + 1, hz: house.hzw + 1, g: house.g }];
  let mill: Windmill | null = null;
  if (hash2(gx + 13, gz + 57) < 0.5) {
    const mp = toW(W / 2 + 10, 0), mx = Math.round(mp[0]), mz = Math.round(mp[1]);
    mill = { x: mx, z: mz, g: Math.round(baseHeight(mx, mz)), fx: swap ? 0 : 1, fz: swap ? 1 : 0 };
    pads.push({ x: mx, z: mz, hx: 4, hz: 4, g: mill.g });
  }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const r of fields) { x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1); z0 = Math.min(z0, r.z0); z1 = Math.max(z1, r.z1); }
  for (const p of pads) { x0 = Math.min(x0, p.x - p.hx - 4); x1 = Math.max(x1, p.x + p.hx + 4); z0 = Math.min(z0, p.z - p.hz - 4); z1 = Math.max(z1, p.z + p.hz + 4); }
  return { fields, house, mill, pads, x0: x0 - 2, x1: x1 + 2, z0: z0 - 2, z1: z1 + 2 };
});

/** The farm whose bounds hold (x, z), if any. */
export function farmFor(x: number, z: number): Farm | null {
  const f = farmAt(Math.floor(x / FG), Math.floor(z / FG));
  return f && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 ? f : null;
}

/** The field under (x, z), if any. */
export function fieldAt(x: number, z: number): Field | null {
  const f = farmFor(x, z);
  if (f) for (const r of f.fields) if (x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) return r;
  return null;
}

/** Farmhouse: stone footing, timber walls with a door and windows, gabled roof, chimney. */
export function farmhouseVox(h: Farmhouse, x: number, y: number, z: number, inf: number): number {
  const ax = Math.abs(x - h.x), az = Math.abs(z - h.z), g = h.g, la = 4, lb = 3;
  const along = h.alongX ? ax : az, across = h.alongX ? az : ax;
  if (y < g - 5 - inf || y > h.top + inf) return 0;
  if (inf === 0 && x === h.chx && z === h.chz && y > g) return 2;
  if (y <= g) return ax <= h.hxw + inf && az <= h.hzw + inf ? 2 : 0;
  if (y <= g + 4) {
    if (ax > h.hxw + inf || az > h.hzw + inf || (ax + inf < h.hxw && az + inf < h.hzw)) return 0;
    if (inf === 0) {
      const side = h.alongX ? z - h.z : x - h.x;
      if (y <= g + 2 && along === 0 && side === -lb) return 0;
      if (y === g + 3 && ((across === lb && along === 2) || (along === la && across === 0))) return 0;
    }
    return 5;
  }
  const i = y - (g + 5);
  return along <= la + 1 + inf && across <= lb + 1 - i + inf ? h.roof : 0;
}

/** Windmill: a tapering whitewashed tower under a thatched cap. The sails are a prop. */
export function windmillVox(m: Windmill, x: number, y: number, z: number, inf: number): number {
  const g = m.g, r = Math.hypot(x - m.x, z - m.z);
  if (y < g - 4 - inf || y > g + 21 + inf || r > 5 + inf) return 0;
  if (y <= g) return r <= 3.8 + inf ? 2 : 0;
  if (y <= g + 15) {
    const rad = 3.6 - (y - g) * 0.09;
    if (r > rad + inf || r + inf < rad - 1.1) return 0;
    return 7;
  }
  return r <= 2.9 - (y - g - 16) * 0.75 + inf ? 6 : 0;
}
