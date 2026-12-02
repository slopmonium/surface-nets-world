// Natural terrain height per biome, blended across biome borders. Buildings and towns are levelled on top of
// this in surface.ts; everything that decides where buildings go reads this raw height instead.
import { WATER } from '../core/constants';
import { fbm2, ridged, smooth, vnoise } from '../core/noise';
import { biomeW, plainsMask } from './biomes';
import { NEEDLE_GRID, needleAt, oasisFor, volcanoNear } from './features';

function desertHeight(x: number, z: number): number {
  const wx = x + 90 * (fbm2(x / 700 + 3, z / 700, 2) - 0.5), wz = z + 90 * (fbm2(x / 700, z / 700 + 7, 2) - 0.5);
  let h = 17 + 30 * fbm2(wx / 900, wz / 900, 3);
  // dunes: long gentle windward slopes and steep lee faces, with crests that wander
  const dd = (wx * 0.8 + wz * 0.45) / 46 + 2.5 * fbm2(wx / 300, wz / 300, 2), f = dd - Math.floor(dd);
  const da = f / 0.7, db = (1 - f) / 0.3, dk = 0.35, dh = Math.max(dk - Math.abs(da - db), 0) / dk;
  const dune = Math.min(da, db) - dh * dh * dk * 0.25;                  // soft-min rounds the crest
  h += 15 * dune * dune * (0.45 + fbm2(wx / 500 + 9, wz / 500, 2));
  const o = oasisFor(x, z);
  if (o) {
    const d = Math.hypot(x - o.x, z - o.z);
    if (d < o.R * 2.4) h += (WATER + 4 - h) * smooth(o.R * 2.4, o.R * 1.1, d);             // a broad hollow
    if (d < o.R * 1.2) h += (WATER - 3 - h) * smooth(o.R * 1.2, o.R * 0.6, d);             // and the pool in it
  }
  return h;
}

function faeHeight(x: number, z: number): number {
  let h = 30 + 36 * fbm2(x / 520 + 2, z / 520 - 5, 3) + 10 * fbm2(x / 140 + 4, z / 140, 2);
  const n = needleAt(Math.floor(x / NEEDLE_GRID), Math.floor(z / NEEDLE_GRID));
  if (n) { const d = Math.hypot(x - n.x, z - n.z); if (d < n.r * 2) h += n.H * Math.pow(smooth(n.r * 2, n.r * 0.35, d), 0.7); }
  return h;
}

function taigaHeight(x: number, z: number): number {
  const wx = x + 120 * (fbm2(x / 800 + 6, z / 800, 2) - 0.5), wz = z + 120 * (fbm2(x / 800, z / 800 - 6, 2) - 0.5);
  let h = 28 + 80 * fbm2(wx / 800, wz / 800, 3);
  h += 70 * ridged(wx / 520, wz / 520) * smooth(0.42, 0.62, fbm2(wx / 1400 + 2, wz / 1400, 2));
  const lk = fbm2(wx / 420 + 7, wz / 420 - 3, 2);
  if (lk < 0.4) h += (WATER - 5 - h) * smooth(0.4, 0.3, lk);          // glacial lakes
  return h + 3 * vnoise(x / 20, z / 20);
}

function blossomHeight(x: number, z: number): number {
  const wx = x + 110 * (fbm2(x / 600 + 1, z / 600, 2) - 0.5), wz = z + 110 * (fbm2(x / 600, z / 600 + 1, 2) - 0.5);
  let h = 20 + 120 * Math.pow(fbm2(wx / 650, wz / 650, 3), 1.6);
  const st = 5, hs = h / st, fl = Math.floor(hs);                        // tea terraces on the mid slopes
  const tm = smooth(26, 38, h) * smooth(140, 110, h);
  h += ((fl + smooth(0.1, 0.28, hs - fl)) * st - h) * tm * 0.92;
  return h + 1.5 * vnoise(x / 12, z / 12);
}

function ashHeight(x: number, z: number): number {
  let h = 28 + 34 * fbm2(x / 600 + 8, z / 600 - 2, 3) + 7 * vnoise(x / 28, z / 28) + 3 * vnoise(x / 9, z / 9);
  const vn = volcanoNear(x, z);
  if (vn && vn.d < 1) {
    const { v, d } = vn;
    h += v.H * Math.pow(1 - d, 1.6) - v.H * 0.5 * smooth(0.24, 0.06, d);
  }
  return h;
}

/** Temperate landforms: seas and lowlands, rolling hills, ridged ranges, terraced mesas, open plains, rivers. */
export function baseHeight(x: number, z: number): number {
  const wx = x + 160 * (fbm2(x / 900, z / 900, 2) - 0.5), wz = z + 160 * (fbm2(x / 900 + 5.2, z / 900 - 3.7, 2) - 0.5);
  let h = -45 + 150 * smooth(0.3, 0.7, fbm2(wx / 2600, wz / 2600, 3));
  h += 40 * (fbm2(wx / 320, wz / 320, 3) - 0.35);
  const mm = smooth(0.47, 0.7, vnoise(wx / 2100 + 9.1, wz / 2100 - 4.4));
  if (mm > 0) h += mm * 260 * ridged(wx / 640, wz / 640);
  const mesa = smooth(0.6, 0.7, vnoise(wx / 1500 - 7.7, wz / 1500 + 2.2)) * (1 - mm);
  if (mesa > 0) {
    const hm = h + 34 * mesa, st = 19, hs = hm / st, fl = Math.floor(hs);
    h = hm + ((fl + smooth(0.3, 0.7, hs - fl)) * st - hm) * mesa;
  }
  const pl = plainsMask(x, z) * (1 - mm);                                   // broad, gently rolling farmland
  if (pl > 0) h += (WATER + 15 + 20 * fbm2(wx / 650 + 2.2, wz / 650 - 7.1, 2) - h) * pl;
  const rv = Math.abs(fbm2(wx / 1100 + 3.3, wz / 1100 + 8.8, 3) - 0.5);
  const fade = smooth(175, 80, h);
  if (fade > 0) {
    const valley = smooth(0.075, 0.02, rv) * fade;
    if (valley > 0 && h > WATER + 7) h += (WATER + 7 - h) * valley * 0.7;
    const bed = smooth(0.021, 0.007, rv) * fade;
    if (bed > 0 && h > WATER - 5) h += (WATER - 5 - h) * bed;
  }
  return h + (5 * vnoise(x / 37, z / 37) + 2.2 * vnoise(x / 9, z / 9)) * (1 - 0.7 * pl);
}

const BIOME_HEIGHT: ReadonlyArray<(x: number, z: number) => number> = [baseHeight, desertHeight, faeHeight, taigaHeight, blossomHeight, ashHeight];

/** Natural ground height: the biome heights blended across borders. */
export function heightRaw(x: number, z: number): number {
  const w = biomeW(x, z);
  const b1 = w.b1, w1 = w.w1, b2 = w.b2, w2 = w.w2;
  let h = w1 * BIOME_HEIGHT[b1](x, z);
  if (w2 > 0.001) h += w2 * BIOME_HEIGHT[b2](x, z);
  return h;
}
