// Finding sites to travel to: the nearest landmark of a biome, searched in growing rings of grid cells.
import { Biome } from '../terrain/biomes';
import { LANDMARK_GRID } from '../terrain/features';
import { FARM_GRID, farmAt } from './farms';
import { landmarkAt } from './landmarks';

export interface LandmarkSpot { x: number; z: number; g: number; rot: number; top: number }

/** The nearest landmark of a biome (for temperate, a farm with a windmill). */
export function findLandmark(type: number, x: number, z: number): LandmarkSpot | null {
  const G = type === Biome.Temperate ? FARM_GRID : LANDMARK_GRID, cx = Math.floor(x / G), cz = Math.floor(z / G);
  for (let r = 0; r < 48; r++) {
    let best: LandmarkSpot | null = null, bd = Infinity;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      let hit: LandmarkSpot | null = null;
      if (type === Biome.Temperate) { const f = farmAt(cx + i, cz + j); if (f && f.mill) hit = { x: f.house.x, z: f.house.z, g: f.house.g, rot: f.house.alongX ? 1 : 0, top: 10 }; }
      else { const lm = landmarkAt(cx + i, cz + j); if (lm && lm.type === type) hit = { x: lm.x, z: lm.z, g: lm.g, rot: lm.rot, top: lm.box.by1 - lm.g }; }
      if (hit) { const d = Math.hypot(hit.x - x, hit.z - z); if (d < bd) { bd = d; best = hit; } }
    }
    if (best) return best;
  }
  return null;
}
