// Biome features on their own grids: desert oases, fae rock needles and ashland volcanoes.
// They only depend on the biome map, so the terrain can be shaped around them.
import { hash2, cellCache } from '../core/noise';
import { Biome, biomeWeight, biomeW } from './biomes';

export interface Oasis { x: number; z: number; R: number }
export interface Needle { x: number; z: number; r: number; H: number }
export interface Volcano { x: number; z: number; R: number; H: number }

/** A jittered point in grid cell (gx, gz), the same recipe for every feature grid. */
function cellPoint(G: number, gx: number, gz: number): [number, number] {
  return [gx * G + G * (0.3 + 0.4 * hash2(gx * 17 + 5, gz * 3 + 11)), gz * G + G * (0.3 + 0.4 * hash2(gx * 7 + 13, gz * 19 + 2))];
}

// ---- Biome landmark sites (the buildings themselves live in sites/landmarks.ts) ----
export const LANDMARK_GRID = 420;
export interface LandmarkSite { x: number; z: number; type: number; rot: number }
/** Where a biome landmark may stand in its grid cell, decided without heights (null: none here). */
export const landmarkSite = cellCache<LandmarkSite | null>((gx, gz) => {
  const G = LANDMARK_GRID;
  const x = Math.round(gx * G + G * (0.3 + 0.4 * hash2(gx + 11, gz + 3))), z = Math.round(gz * G + G * (0.3 + 0.4 * hash2(gx + 5, gz + 17)));
  const w = biomeW(x, z);
  const b = w.b1;
  if (b !== Biome.Temperate && w.w1 > 0.97 && hash2(gx * 7 + 5, gz * 13 + 1) < 0.6) return { x, z, type: b, rot: hash2(gx, gz) < 0.5 ? 0 : 1 };
  return null;
});

// ---- Desert oases: basins down to the waterline, ringed by palms ----
const OG = 480;
const oasisAt = cellCache<Oasis | null>((gx, gz) => {
  const [x, z] = cellPoint(OG, gx, gz);
  return hash2(gx * 5 + 1, gz * 9 + 4) < 0.4 && biomeWeight(x, z, Biome.Dunes) > 0.9 ? { x, z, R: 15 + 10 * hash2(gx + 3, gz + 8) } : null;
});
// Every pyramid site gets its own oasis off to one side, between the pyramid and the travel viewpoint.
const pyramidOasis = cellCache<Oasis | null>((gx, gz) => {
  const s = landmarkSite(gx, gz);
  if (!s || s.type !== Biome.Dunes) return null;
  return s.rot ? { x: s.x - 40, z: s.z + 60, R: 17 } : { x: s.x - 60, z: s.z - 40, R: 17 };
});
/** The oasis whose basin may reach (x, z), if any. */
export function oasisFor(x: number, z: number): Oasis | null {
  const p = pyramidOasis(Math.floor(x / LANDMARK_GRID), Math.floor(z / LANDMARK_GRID));
  if (p && Math.abs(x - p.x) < p.R * 3 && Math.abs(z - p.z) < p.R * 3) return p;
  return oasisAt(Math.floor(x / OG), Math.floor(z / OG));
}

// ---- Fae glade rock needles ----
export const NEEDLE_GRID = 140;
export const needleAt = cellCache<Needle | null>((gx, gz) => {
  const [x, z] = cellPoint(NEEDLE_GRID, gx, gz);
  return hash2(gx * 3 + 7, gz * 5 + 1) < 0.32 && biomeWeight(x, z, Biome.Fae) > 0.85 ? { x, z, r: 4 + 3 * hash2(gx + 1, gz + 2), H: 28 + 34 * hash2(gx + 5, gz + 9) } : null;
});

// ---- Ashland volcanoes with crater lava lakes ----
export const VOLCANO_GRID = 760;
export const volcanoAt = cellCache<Volcano | null>((gx, gz) => {
  const [x, z] = cellPoint(VOLCANO_GRID, gx, gz);
  return hash2(gx * 11 + 2, gz * 7 + 9) < 0.75 && biomeWeight(x, z, Biome.Ash) > 0.9 ? { x, z, R: 150 + 90 * hash2(gx + 4, gz + 6), H: 140 + 90 * hash2(gx + 7, gz + 3) } : null;
});
/** The nearest volcano and the distance to it in units of its radius, if within 1.5 radii. */
export function volcanoNear(x: number, z: number): { v: Volcano; d: number } | null {
  const gx = Math.floor(x / VOLCANO_GRID), gz = Math.floor(z / VOLCANO_GRID);
  let best: Volcano | null = null, bd = Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const v = volcanoAt(gx + i, gz + j);
    if (!v) continue;
    const d = Math.hypot(x - v.x, z - v.z) / v.R;
    if (d < bd) { bd = d; best = v; }
  }
  return best && bd < 1.5 ? { v: best, d: bd } : null;
}
