// Surface colour per biome, blended across biome borders: beaches, meadows with wildflowers, forest floor,
// heath, layered cliffs and snow in the temperate lands; town streets and farm fields; dunes, fae moss, taiga
// snow, blossom terraces and ash with lava cracks elsewhere.
import { WATER } from '../core/constants';
import { fbm2, hash3, smooth, vnoise } from '../core/noise';
import { Biome, biomeW, forestMask, moisture, plainsMask } from '../terrain/biomes';
import { oasisFor, volcanoNear } from '../terrain/features';
import { fieldAt, type Field } from '../sites/farms';
import { townSurface, TownGround } from '../towns/registry';

/** Writes rgb (0..255) at out[o..o+2]. */
type ColorOut = Float32Array | Uint8Array;

/** What a surface point looks like besides its colour. */
export interface Shade {
  /** Glow amount 0..1 (lava, fae flowers). */
  glow: number;
  /** Cobbled town ground. */
  paved: boolean;
}

const STRATA = [[182, 150, 116], [164, 134, 106], [196, 168, 132], [172, 142, 112]];
// Town ground: main street, street, alley, wall lane, paving, yard, country road, quayside
const TOWN_COL: ReadonlyArray<readonly number[]> = [[], [184, 168, 142], [174, 158, 132], [150, 134, 108], [164, 148, 120], [198, 186, 162], [98, 134, 62], [164, 140, 100], [182, 174, 156]];
// [crop rows, furrows] for wheat, barley, greens, lavender, pumpkins, fallow
const CROP_COL = [[[222, 184, 86], [146, 114, 70]], [[204, 196, 124], [138, 116, 76]], [[86, 146, 58], [116, 88, 60]],
                  [[148, 108, 192], [96, 112, 68]], [[92, 130, 54], [120, 94, 62]], [[124, 94, 66], [110, 82, 58]]];

/** Temperate colour; returns whether the point is cobbled town ground. */
function temperateColor(out: ColorOut, o: number, wx: number, wy: number, wz: number, ny: number, step: number): boolean {
  let paved = false;
  const v = vnoise(wx / 55, wz / 55);
  let r: number, g: number, b: number;
  // layered rock, greyer in the high ranges
  const sb = wy * 0.16 + 2.4 * vnoise(wx / 120, wz / 120), fl = Math.floor(sb);
  let rr: number, rg: number, rb: number;
  if (step >= 4) { rr = 170; rg = 140; rb = 112; }
  else {
    const A = STRATA[fl & 3], B = STRATA[(fl + 1) & 3], t = smooth(0.6, 1, sb - fl);
    rr = A[0] + (B[0] - A[0]) * t; rg = A[1] + (B[1] - A[1]) * t; rb = A[2] + (B[2] - A[2]) * t;
  }
  const grey = smooth(110, 200, wy);
  rr += (132 - rr) * grey; rg += (132 - rg) * grey; rb += (142 - rb) * grey;

  const snowLine = 205 + 30 * vnoise(wx / 300, wz / 300);
  const pl = plainsMask(wx, wz);
  let fld: Field | null = null, ts: number = TownGround.None;
  if (wy < WATER + 2.4 + 1.6 * v && ny > 0.45) {                       // sand: beaches, river banks, seabed
    r = 212 + 10 * v; g = 192 + 8 * v; b = 146;
  } else if (wy > snowLine && ny > 0.55) {                             // snow
    r = 238; g = 243; b = 250;
  } else if (ny > 0.6 && (ts = townSurface(wx, wz)) && (ts !== TownGround.CountryRoad || step <= 4)) {   // town streets, squares, yards, country roads
    if (ts !== TownGround.Yard && ts !== TownGround.CountryRoad && step <= 2) paved = true;
    const C = TOWN_COL[ts], f = step <= 2 ? hash3(Math.floor(wx / (ts === TownGround.Paving ? 2 : 1)), 7, Math.floor(wz / (ts === TownGround.Paving ? 2 : 1))) - 0.5 : 0;
    r = C[0] + 22 * f + 10 * v; g = C[1] + 20 * f + 8 * v; b = C[2] + 16 * f + 6 * v;
    if (ts === TownGround.Yard && step <= 2 && vnoise(wx / 7 + 3, wz / 7) > 0.66) {                 // kitchen gardens
      const row = (wx + wz) * 0.7 - Math.floor((wx + wz) * 0.7) < 0.5; r = row ? 88 : 122; g = row ? 128 : 98; b = row ? 56 : 70;
    }
    if (step >= 4 && ts !== TownGround.CountryRoad) { r = (r + 160) / 2; g = (g + 140) / 2; b = (b + 110) / 2; }
  } else if (pl > 0.5 && ny > 0.8 && (fld = fieldAt(wx, wz))) {        // farm fields: crop rows and furrows
    const C = CROP_COL[fld.crop], rc = fld.rowsAlongX ? wz : wx;
    const A = step >= 2 ? [(C[0][0] + C[1][0]) / 2, (C[0][1] + C[1][1]) / 2, (C[0][2] + C[1][2]) / 2] : (rc / 2 - Math.floor(rc / 2) < 0.5 ? C[0] : C[1]);
    r = A[0]; g = A[1]; b = A[2];
  } else {
    const m = moisture(wx, wz), f = forestMask(wx, wz);
    r = 98 + 58 * (1 - m) + 18 * v; g = 150 + 16 * (1 - m) + 10 * v; b = 58 + 22 * (1 - m);   // lush ↔ dry grass
    r += (152 - r) * pl * 0.45; g += (170 - g) * pl * 0.45; b += (72 - b) * pl * 0.45;          // sunny plains
    r += (56 - r) * f * 0.8; g += (98 - g) * f * 0.8; b += (50 - b) * f * 0.8;                  // forest floor
    const heath = smooth(125, 185, wy + 25 * v) * (1 - f * 0.5);                                 // highland heath
    r += (132 - r) * heath * 0.8; g += (110 - g) * heath * 0.8; b += (110 - b) * heath * 0.8;
    const patch = smooth(0.62, 0.78, vnoise(wx / 16 + 3.1, wz / 16 - 8.2));                   // wildflower patches
    if (step === 1 && patch > 0 && f < 0.35 && heath < 0.5) {
      const s = hash3(Math.floor(wx), Math.floor(wy * 0.5), Math.floor(wz)) / patch;
      const kind = vnoise(wx / 40 - 6.6, wz / 40 + 1.3);
      if (s < 0.13) {
        if (kind < 0.55) { r = 226; g = 198; b = 92; } else { r = 176; g = 126; b = 188; }
      }
    }
    const rk = smooth(0.8, 0.6, ny);                                                             // steep ground shows rock
    r += (rr - r) * rk; g += (rg - g) * rk; b += (rb - b) * rk;
    if (wy > snowLine - 15 && ny > 0.55) { const s = smooth(snowLine - 15, snowLine, wy); r += (238 - r) * s; g += (243 - g) * s; b += (250 - b) * s; }
  }
  if (ny <= 0.45 && wy < WATER + 3) { r = rr; g = rg; b = rb; }
  out[o] = r; out[o + 1] = g; out[o + 2] = b;
  return paved;
}

// The other biomes each write rgb and return a glow amount (0..1).
function desertColor(out: ColorOut, o: number, wx: number, wy: number, wz: number, ny: number, step: number): number {
  const v = vnoise(wx / 60, wz / 60);
  let r = 230 + 10 * v, g = 198 + 10 * v, b = 142 + 8 * v;
  if (step <= 2) { const rp = Math.sin((wx * 0.9 + wz * 0.45) * 1.7 + 3 * vnoise(wx / 9, wz / 9)); r += rp * 6; g += rp * 6; b += rp * 4; }   // wind ripples
  const o2 = oasisFor(wx, wz);
  if (o2) {
    const d = Math.hypot(wx - o2.x, wz - o2.z);
    if (wy < WATER + 1.8) { r = 200; g = 172; b = 122; }                                    // wet sand
    else { const gr = smooth(o2.R * 2.2, o2.R * 1.3, d) * (0.8 + 0.2 * v); r += (96 - r) * gr; g += (150 - g) * gr; b += (68 - b) * gr; }
  }
  const rk = smooth(0.72, 0.55, ny) * (o2 && Math.hypot(wx - o2.x, wz - o2.z) < o2.R * 2.6 ? 0 : 1);   // sandstone where it's steep
  if (rk > 0) {
    const sb = wy * 0.22 + 2 * vnoise(wx / 80, wz / 80), t = sb - Math.floor(sb) < 0.5 ? 0 : 1;
    r += ((t ? 206 : 186) - r) * rk; g += ((t ? 142 : 120) - g) * rk; b += ((t ? 92 : 78) - b) * rk;
  }
  out[o] = r; out[o + 1] = g; out[o + 2] = b;
  return 0;
}

function faeColor(out: ColorOut, o: number, wx: number, wy: number, wz: number, ny: number, step: number): number {
  const v = vnoise(wx / 45, wz / 45), patch = smooth(0.58, 0.74, vnoise(wx / 70 + 3, wz / 70 - 6));
  let r = 70 + 34 * v, g = 150 + 20 * v, b = 120 + 16 * v;                                  // teal grass
  r += (136 - r) * patch * 0.8; g += (100 - g) * patch * 0.8; b += (182 - b) * patch * 0.8;   // violet moss
  let glow = 0;
  if (step === 1 && ny > 0.8) {                                                              // glowing flowers
    const s = hash3(Math.floor(wx), Math.floor(wy * 0.5), Math.floor(wz));
    if (s < 0.008) { r = 120; g = 220; b = 220; glow = 0.55; } else if (s < 0.012) { r = 214; g = 140; b = 220; glow = 0.55; }
  }
  const rk = smooth(0.75, 0.5, ny);                                                          // pale needle rock
  if (rk > 0) { const sb = wy * 0.3 + vnoise(wx / 30, wz / 30) * 2, t = (sb - Math.floor(sb)) < 0.5; r += ((t ? 176 : 150) - r) * rk; g += ((t ? 164 : 140) - g) * rk; b += ((t ? 196 : 176) - b) * rk; glow *= 1 - rk; }
  out[o] = r; out[o + 1] = g; out[o + 2] = b;
  return glow;
}

function taigaColor(out: ColorOut, o: number, wx: number, wy: number, wz: number, ny: number): number {
  const v = vnoise(wx / 50, wz / 50);
  let r = 214 + 14 * v, g = 224 + 12 * v, b = 240 + 6 * v;                                  // snow, faintly blue
  const drift = vnoise(wx / 14, wz / 14);
  r -= 8 * drift; g -= 6 * drift; b -= 2 * drift;
  const tundra = smooth(0.56, 0.7, vnoise(wx / 90 + 7, wz / 90 - 1)) * smooth(0.8, 0.95, ny);
  r += (112 - r) * tundra * 0.75; g += (116 - g) * tundra * 0.75; b += (92 - b) * tundra * 0.75;
  if (wy < WATER + 1.6) { r = 196; g = 222; b = 238; }                                       // ice at the lake shore
  const rk = smooth(0.68, 0.45, ny);
  r += (88 - r) * rk; g += (96 - g) * rk; b += (110 - b) * rk;
  out[o] = r; out[o + 1] = g; out[o + 2] = b;
  return 0;
}

function blossomColor(out: ColorOut, o: number, wx: number, wy: number, wz: number, ny: number): number {
  const v = vnoise(wx / 40, wz / 40);
  let r = 84 + 20 * v, g = 138 + 16 * v, b = 80 + 6 * v;
  if (ny > 0.97 && wy > 30 && wy < 135) { r += 12; g += 12; b -= 4; }                        // terrace flats, a brighter green
  const petals = smooth(0.7, 0.84, vnoise(wx / 18 + 9, wz / 18 - 4));
  r += (226 - r) * petals * 0.55; g += (148 - g) * petals * 0.55; b += (182 - b) * petals * 0.55;
  const rk = smooth(0.7, 0.45, ny);                                                          // mossy stone risers
  const st = vnoise(wx / 6, wy / 2 + wz / 6);
  r += (104 + 30 * st - r) * rk; g += (112 + 26 * st - g) * rk; b += (90 + 20 * st - b) * rk;
  out[o] = r; out[o + 1] = g; out[o + 2] = b;
  return 0;
}

function ashColor(out: ColorOut, o: number, wx: number, _wy: number, wz: number, ny: number, step: number): number {
  const v = vnoise(wx / 40, wz / 40);
  let r = 60 + 26 * v, g = 54 + 22 * v, b = 56 + 20 * v;                                      // basalt
  const ash = smooth(0.82, 0.95, ny) * smooth(0.45, 0.7, vnoise(wx / 120 + 2, wz / 120));
  r += (112 - r) * ash; g += (106 - g) * ash; b += (102 - b) * ash;
  let lava = 0;
  if (ny > 0.55) {                                                                           // cracks across the flats, even width
    const f0 = fbm2(wx / 90 + 3.3, wz / 90 - 1.1, 3) - 0.5;
    if (Math.abs(f0) < 0.05) {
      const gx = fbm2((wx + 1) / 90 + 3.3, wz / 90 - 1.1, 3) - 0.5 - f0, gz = fbm2(wx / 90 + 3.3, (wz + 1) / 90 - 1.1, 3) - 0.5 - f0;
      const dist = Math.abs(f0) / Math.max(Math.hypot(gx, gz), 1e-4);
      lava = smooth(0.9 + 0.5 * step, 0.2, dist);
    }
  }
  const vn = volcanoNear(wx, wz);
  if (vn && vn.d < 1) {
    const { v: vv, d } = vn;
    if (d < 0.14) lava = 1;                                                                   // the crater's lava lake
    const ang = Math.atan2(wz - vv.z, wx - vv.x), s = Math.abs(((ang * 7 / Math.PI + 2 * fbm2(wx / 60, wz / 60, 2)) % 1 + 1) % 1 - 0.5);
    if (d > 0.18 && d < 0.85) lava = Math.max(lava, smooth(0.03 * (1 - d), 0.006, s) * smooth(0.85, 0.6, d));   // flows down the flanks
  }
  if (lava > 0) { const hot = lava * lava; r += (150 + 100 * hot - r) * lava; g += (28 + 58 * hot - g) * lava; b += (12 + 8 * hot - b) * lava; }
  out[o] = r; out[o + 1] = g; out[o + 2] = b;
  return lava;
}

type BiomeColor = (out: ColorOut, o: number, wx: number, wy: number, wz: number, ny: number, step: number) => number;
const BIOME_COLOR: ReadonlyArray<BiomeColor | null> = [null, desertColor, faeColor, taigaColor, blossomColor, ashColor];
const ctmp = new Float32Array(4);

/** One biome's colour into out[o..]; glow and paving are reported in `shade`. */
function biomeColor(b: number, out: ColorOut, o: number, wx: number, wy: number, wz: number, ny: number, step: number, shade: Shade): number {
  if (b !== Biome.Temperate) return BIOME_COLOR[b]!(out, o, wx, wy, wz, ny, step);
  if (temperateColor(out, o, wx, wy, wz, ny, step)) shade.paved = true;
  return 0;
}

/**
 * Colour of the terrain surface at a world point with upward normal component ny, blended between the two
 * nearest biomes. `step` is the sample spacing (1 << level): coarse levels skip the finest detail.
 */
export function terrainColor(out: ColorOut, o: number, wx: number, wy: number, wz: number, ny: number, step: number, shade: Shade): void {
  shade.paved = false;
  const w = biomeW(wx, wz);
  const b1 = w.b1, w1 = w.w1, b2 = w.b2, w2 = w.w2;
  const g1 = biomeColor(b1, out, o, wx, wy, wz, ny, step, shade);
  let glow = g1 * w1;
  if (w2 > 0.02) {
    const g2 = biomeColor(b2, ctmp, 0, wx, wy, wz, ny, step, shade);
    for (let k = 0; k < 3; k++) out[o + k] = out[o + k] * w1 + ctmp[k] * w2;
    glow += g2 * w2;
  }
  shade.glow = glow;
}
