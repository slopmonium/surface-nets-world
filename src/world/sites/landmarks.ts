// Biome landmarks, built from block voxels like everything else: a pyramid in the dunes, a marble shrine in the
// fae glades, a longhouse in the taiga, a pagoda in the blossom vales and a basalt spire in the ashlands.
// Materials: 8 sandstone, 9 gold, 10 marble, 11 dark roof tile, 12 red lacquer, 13 basalt brick, 14 emberglass (glows)
import { WATER } from '../core/constants';
import { cellCache } from '../core/noise';
import { Biome } from '../terrain/biomes';
import { LANDMARK_GRID, landmarkSite, volcanoNear } from '../terrain/features';
import { heightRaw } from '../terrain/landforms';
import type { Pad } from './pad';

const LG = LANDMARK_GRID;
const LM_HALF = [0, 22, 10, 12, 9, 8];        // footprint half-size per biome landmark
const LM_TOP = [0, 22, 13, 15, 29, 37];

export interface Landmark {
  type: number; x: number; z: number; g: number; rot: number; pad: Pad;
  box: { bx0: number; bx1: number; bz0: number; bz1: number; by0: number; by1: number };
}

export const landmarkAt = cellCache<Landmark | null>((gx, gz) => {
  const s = landmarkSite(gx, gz);
  if (!s) return null;
  const { x, z, type: b, rot } = s, R = LM_HALF[b];
  let lo = Infinity, hi = -Infinity;
  for (const [dx, dz] of [[0, 0], [-R, -R], [R, -R], [-R, R], [R, R], [0, -R], [0, R], [-R, 0], [R, 0]]) {
    const h = heightRaw(x + dx, z + dz);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const vn = b === Biome.Ash ? volcanoNear(x, z) : null;
  if (!(lo > WATER + 3 && hi - lo < 22 && !(vn && vn.d < 1.1))) return null;
  const g = Math.round(lo * 0.6 + hi * 0.4);
  const hx = b === Biome.Taiga ? (rot ? 7 : 13) : R, hz = b === Biome.Taiga ? (rot ? 13 : 7) : R;
  return { type: b, x, z, g, rot, pad: { x, z, hx, hz, g }, box: { bx0: x - hx - 2, bx1: x + hx + 2, bz0: z - hz - 2, bz1: z + hz + 2, by0: g - 6, by1: g + LM_TOP[b] } };
});

export const landmarkFor = (x: number, z: number): Landmark | null => landmarkAt(Math.floor(x / LG), Math.floor(z / LG));

/** Dune sea: a stepped sandstone pyramid with a gold capstone, an entrance, and two obelisks. */
function pyramidVox(L: Landmark, x: number, y: number, z: number): number {
  const dx = x - L.x, dz = z - L.z, g = L.g, H0 = 14;
  const fwd = L.rot ? dx : dz, side = L.rot ? dz : dx, m = Math.max(Math.abs(dx), Math.abs(dz));
  if (Math.abs(fwd + H0 + 6) <= 1 && Math.abs(Math.abs(side) - 7) <= 1) {          // obelisk bases
    if (y <= g) return y >= g - 4 ? 8 : 0;
    if (y === g + 1) return 8;
  }
  if (fwd === -H0 - 6 && Math.abs(side) === 7 && y >= g + 2 && y <= g + 11) return y === g + 11 ? 9 : 8;
  if (y < g - 6 || m > H0) return 0;
  if (y <= g) return 8;
  const i = Math.floor((y - g - 1) / 2);
  if (i > 8) return y <= g + 20 && m <= 1 ? 9 : 0;
  if (m > H0 - Math.round(i * 1.45)) return 0;
  if (Math.abs(side) <= 1 && fwd < -H0 + Math.round(i * 1.45) + 5 && y <= g + 3) return 0;   // entrance passage
  return 8;
}

/** Fae glade: a marble shrine, a ring of pillars around a dais that holds a giant glowing crystal. */
function shrineVox(L: Landmark, x: number, y: number, z: number): number {
  const r = Math.hypot(x - L.x, z - L.z), g = L.g;
  if (y < g - 4 || y > g + 12 || r > 9.5) return 0;
  if (y <= g) return r <= 9.2 ? 10 : 0;
  if (y === g + 1) return r <= 7.6 ? 10 : 0;
  if (y === g + 2 && r <= 4.6) return 10;
  if (y === g + 11) return r >= 5.5 && r <= 7.5 ? 10 : 0;
  const k = Math.round(Math.atan2(z - L.z, x - L.x) / (Math.PI / 3));
  return x === L.x + Math.round(Math.cos(k * Math.PI / 3) * 6.5) && z === L.z + Math.round(Math.sin(k * Math.PI / 3) * 6.5) && y >= g + 2 ? 10 : 0;
}

/** Frozen taiga: a timber longhouse under a steep shingled roof, with crossed horns on the gables. */
function longhouseVox(L: Landmark, x: number, y: number, z: number): number {
  const dx = x - L.x, dz = z - L.z, g = L.g, la = 10, lb = 4;
  const along = Math.abs(L.rot ? dz : dx), across = Math.abs(L.rot ? dx : dz);
  if (y < g - 4 || y > g + 14) return 0;
  if (y <= g) return along <= la && across <= lb ? 2 : 0;
  if (y <= g + 4) {
    if (along > la || across > lb || (along < la && across < lb)) return 0;
    if (along === la && across === 0 && y <= g + 3) return 0;
    if (along === la && across === 1 && y <= g + 3) return 0;
    if (across === lb && along % 4 === 2 && y === g + 3) return 0;
    return along === la && across === lb ? 2 : 5;
  }
  const i = y - (g + 5), w = lb + 1 - Math.floor(i * 0.75);
  if (along <= la + 1 && across <= w) {
    if (across > lb + 1 - Math.floor((i + 1) * 0.75) && i > 0) return 15;                 // snow on the exposed courses
    return along >= la ? 5 : 11;                                                            // timber gables, dark shingles below
  }
  return along === la + 1 && across === 1 && y >= g + 12 && y <= g + 13 ? 5 : 0;   // gable horns
}

/** Blossom vale: a four-tier pagoda of plaster and red lacquer under sweeping dark tile roofs, with a gold spire. */
function pagodaVox(L: Landmark, x: number, y: number, z: number): number {
  const ax = Math.abs(x - L.x), az = Math.abs(z - L.z), m = Math.max(ax, az), g = L.g;
  if (y < g - 4 || y > g + 28) return 0;
  if (y <= g) return m <= 8 ? 2 : 0;
  if (y === g + 1) return m <= 7 ? 2 : 0;
  if (y >= g + 22) return (ax === 0 && az === 0 && y <= g + 27) || (y === g + 24 && m === 1 && (ax === 0 || az === 0)) ? 9 : 0;
  const t = Math.floor((y - g - 2) / 5), yb = g + 2 + t * 5, f = 5 - t;
  if (y <= yb + 2) {
    if (m !== f) return 0;
    if (ax === f && az === f) return 12;
    if (y === yb + 2) return 12;
    if (y === yb + 1 && Math.min(ax, az) <= 1) return 0;
    return 7;
  }
  if (y === yb + 3) return m <= f + 2 ? 11 : 0;
  if (m <= f + 1) return 11;
  return ax === f + 2 && az === f + 2 ? 11 : 0;     // upturned eave corners
}

/** Ashlands: a tapering basalt spire with glowing slits, a battlemented crown and corner spikes. */
function spireVox(L: Landmark, x: number, y: number, z: number): number {
  const ax = Math.abs(x - L.x), az = Math.abs(z - L.z), m = Math.max(ax, az), g = L.g, h = y - g;
  if (y < g - 5 || h > 36 || m > 7) return 0;
  if (h <= 0) return 13;
  if (h <= 31) {
    const hw = h <= 8 ? 6 : h <= 18 ? 5 : h <= 27 ? 4 : 3;
    if (m > hw || (m < hw && h > 1)) return 0;
    if (ax === hw && az === hw) return 13;
    if ((h % 7 === 3 || h % 7 === 4) && Math.min(ax, az) === 0) return 14;
    return 13;
  }
  if (h === 32) return m <= 4 ? 13 : 0;
  if (ax === 4 && az === 4) return 13;
  return h === 33 && m === 4 && ((x + z) & 1) === 0 ? 13 : 0;
}

const LM_VOX: ReadonlyArray<((L: Landmark, x: number, y: number, z: number) => number) | null> = [null, pyramidVox, shrineVox, longhouseVox, pagodaVox, spireVox];

/** Material of a landmark at a voxel. */
export const landmarkVox = (L: Landmark, x: number, y: number, z: number): number => LM_VOX[L.type]!(L, x, y, z);

export function landmarksNear(x0: number, z0: number, x1: number, z1: number): Landmark[] {
  const out: Landmark[] = [];
  for (let gx = Math.floor((x0 - 40) / LG); gx <= Math.floor((x1 + 40) / LG); gx++)
    for (let gz = Math.floor((z0 - 40) / LG); gz <= Math.floor((z1 + 40) / LG); gz++) {
      const lm = landmarkAt(gx, gz);
      if (lm && lm.box.bx1 >= x0 && lm.box.bx0 <= x1 && lm.box.bz1 >= z0 && lm.box.bz0 <= z1) out.push(lm);
    }
  return out;
}
