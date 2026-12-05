// The biome map: large Voronoi regions with meandering, softly blended borders.
import { hash2, smooth, vnoise, fbm2 } from '../core/noise';

export const Biome = {
  Temperate: 0,
  Dunes: 1,
  Fae: 2,
  Taiga: 3,
  Blossom: 4,
  Ash: 5
} as const;
export type BiomeId = (typeof Biome)[keyof typeof Biome];
export const BIOME_COUNT = 6;

/** The two nearest biomes at a point and how much each counts (w1 + w2 = 1). */
export interface BiomeWeights { b1: number; w1: number; b2: number; w2: number }

interface BiomeCell { x: number; z: number; b: number }

const BG = 1700;
const cells = new Map<number, BiomeCell>();
function biomeCell(gx: number, gz: number): BiomeCell {
  const key = (gx + 1e5) * 2e5 + (gz + 1e5);
  let c = cells.get(key);
  if (!c) {
    const r = hash2(gx * 13 + 7, gz * 29 + 3);
    c = { x: (gx + 0.2 + 0.6 * hash2(gx * 7 + 1, gz * 3 + 5)) * BG, z: (gz + 0.2 + 0.6 * hash2(gx * 5 + 9, gz * 11 + 2)) * BG,
          b: r < 0.3 ? 0 : 1 + Math.min(4, Math.floor((r - 0.3) / 0.7 * 5)) };
    if (gx === 0 && gz === 1) { c.x = 520; c.z = 2150; c.b = 0; }   // home: the farmland the page opens on
    cells.set(key, c);
  }
  return c;
}

const shared: BiomeWeights = { b1: 0, w1: 1, b2: 0, w2: 0 };
const dB = new Float64Array(BIOME_COUNT);
// The 3 x 3 cells round the last grid cell asked about (neighbouring points nearly always share it), and the last
// point asked about (terrain colour and heights ask about the same point several times in a row).
let blockGx = NaN, blockGz = NaN, lastX = NaN, lastZ = NaN;
const block: BiomeCell[] = [];

/**
 * The biome weights at a point. For speed this returns one shared object that the next call overwrites:
 * copy what you need out of it before calling anything that might look up another point.
 */
export function biomeW(x: number, z: number): Readonly<BiomeWeights> {
  if (x === lastX && z === lastZ) return shared;
  const qx = x + 240 * (vnoise(x / 700 + 31, z / 700 - 17) - 0.5), qz = z + 240 * (vnoise(x / 700 - 9, z / 700 + 23) - 0.5);
  const gx = Math.floor(qx / BG), gz = Math.floor(qz / BG);
  if (gx !== blockGx || gz !== blockGz) {
    blockGx = gx; blockGz = gz;
    for (let i = -1, n = 0; i <= 1; i++) for (let j = -1; j <= 1; j++) block[n++] = biomeCell(gx + i, gz + j);
  }
  dB.fill(Infinity);
  for (let n = 0; n < 9; n++) {
    const c = block[n], d = Math.hypot(qx - c.x, qz - c.z);
    if (d < dB[c.b]) dB[c.b] = d;
  }
  let b1 = 0, b2 = -1;
  for (let b = 1; b < BIOME_COUNT; b++) if (dB[b] < dB[b1]) b1 = b;
  for (let b = 0; b < BIOME_COUNT; b++) if (b !== b1 && (b2 < 0 || dB[b] < dB[b2])) b2 = b;
  const w1 = dB[b2] === Infinity ? 1 : 0.5 + 0.5 * smooth(0, 320, dB[b2] - dB[b1]);
  shared.b1 = b1; shared.w1 = w1; shared.b2 = b2 < 0 ? b1 : b2; shared.w2 = 1 - w1;
  lastX = x; lastZ = z;
  return shared;
}

/** How much of biome b there is at a point, 0..1. */
export function biomeWeight(x: number, z: number, b: number): number {
  const w = biomeW(x, z);
  return w.b1 === b ? w.w1 : w.b2 === b ? w.w2 : 0;
}

// ---- Regions inside the temperate biome: moisture, open plains, forests ----
/** `f`, remembering its last answer: callers often ask about the same point several times in a row. */
function lastPoint(f: (x: number, z: number) => number): (x: number, z: number) => number {
  let lx = NaN, lz = NaN, lv = 0;
  return (x, z) => { if (x !== lx || z !== lz) { lv = f(x, z); lx = x; lz = z; } return lv; };
}
export const moisture = lastPoint((x, z) => fbm2(x / 1300 + 21.1, z / 1300 - 4.2, 2));
export const plainsRaw = lastPoint((x, z) => smooth(0.56, 0.67, fbm2(x / 1900 - 31.4, z / 1900 + 17.2, 2)));
export const plainsMask = (x: number, z: number): number => plainsRaw(x, z) * biomeWeight(x, z, Biome.Temperate);
export const forestMask = (x: number, z: number): number =>
  smooth(0.47, 0.6, fbm2(x / 300 + 13.7, z / 300 + 1.9, 3) * 0.75 + moisture(x, z) * 0.35) * (1 - plainsMask(x, z));

// How much near-surface 3D noise each biome gets: rough ashlands, crisp dunes and terraces.
const AMP = [1, 0.12, 0.55, 0.5, 0.25, 1.1];
/** Amplitude of the near-surface 3D noise from the biomes alone (towns calm it further; see surface.ts). */
export function biomeNoiseAmp(x: number, z: number): number {
  const w = biomeW(x, z);
  const b1 = w.b1, w1 = w.w1, b2 = w.b2, w2 = w.w2;
  const pl = plainsRaw(x, z);
  const a = (b: number) => b === 0 ? 1 - 0.85 * pl : AMP[b];
  return 9 * (a(b1) * w1 + a(b2) * w2);
}
