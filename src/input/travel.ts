// Travel: where to put the camera to show the nearest town or biome landmark.
import type { Island, LandmarkSpot, TownSummary } from '../world/World';

/** Destinations: 0-5 a biome's landmark (temperate: a farm with a windmill), 6 a walled town, 7 a river town. */
export const Destination = { WalledTown: 6, RiverTown: 7 } as const;
const LAND_NAMES = ['farm', 'pyramid', 'crystal shrine', 'longhouse', 'pagoda', 'basalt spire', 'walled town', 'river town'];

export interface TravelWorld {
  readonly water: number;
  height(x: number, z: number): number;
  islandAt(gx: number, gz: number): Island | null;
  findTown(x: number, z: number, wantRiver: boolean): TownSummary | null;
  findLandmark(biome: number, x: number, z: number): LandmarkSpot | null;
}

type V3 = { x: number; y: number; z: number };
export type TravelPlan = { camera: V3; target: V3; note: string } | { camera: null; target: null; note: string };

const notFound = (dest: number): TravelPlan => ({ camera: null, target: null, note: 'No ' + LAND_NAMES[dest] + ' within reach of here. Fly on and try again.' });
const found = (what: string, d: number) => 'Showing the nearest ' + what + ', ' + Math.round(d).toLocaleString() + ' blocks from where you were.';

export function planTravel(w: TravelWorld, dest: number, from: { x: number; z: number }): TravelPlan {
  if (dest === Destination.WalledTown || dest === Destination.RiverTown) {     // a town: look down over the wall from outside a gate
    const tw = w.findTown(from.x, from.z, dest === Destination.RiverTown);
    if (!tw) return notFound(dest);
    const gt = tw.gates[0];
    let ax = gt.x - tw.x, az = gt.z - tw.z;
    if (tw.river) { ax = tw.river.tx + 0.45 * tw.river.tz; az = tw.river.tz - 0.45 * tw.river.tx; }   // down the river, a little to one side
    const al = Math.hypot(ax, az) || 1, d = tw.R * 1.55;
    const cx = tw.x + ax / al * d + (tw.river ? 0 : az / al * d * 0.35), cz = tw.z + az / al * d - (tw.river ? 0 : ax / al * d * 0.35);
    return {
      camera: { x: cx, y: Math.max(w.height(cx, cz), w.water, tw.g) + tw.R * 0.62, z: cz },
      target: { x: tw.x + ax / al * tw.R * 0.15, y: tw.g + 4, z: tw.z + az / al * tw.R * 0.15 },
      note: found(tw.river ? 'river town' : 'walled town', Math.hypot(tw.x - from.x, tw.z - from.z))
    };
  }
  const lm = w.findLandmark(dest, from.x, from.z);
  if (!lm) return notFound(dest);
  const fx = lm.rot ? -1 : 0, fz = lm.rot ? 0 : -1;               // view the front, from slightly to one side
  const dist = 62 + lm.top * 1.6;
  const islandIn = (x: number, y: number, z: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const s = w.islandAt(Math.floor(x / 700) + i, Math.floor(z / 700) + j);
      if (s && x > s.x0 - 70 && x < s.x1 + 70 && z > s.z0 - 70 && z < s.z1 + 70 && s.y0 < y + 160) return true;
    }
    return false;
  };
  let cx = 0, cz = 0, cy = 0;
  for (const sd of [0.45, -0.45, 0.9, -0.9, 0.2]) {
    cx = lm.x + fx * dist + fz * dist * sd; cz = lm.z + fz * dist - fx * dist * sd;
    cy = Math.max(w.height(cx, cz), w.water) + 22 + lm.top * 0.5;
    if (!islandIn(cx, cy, cz) && !islandIn((cx + lm.x) / 2, (cy + lm.g) / 2 + 20, (cz + lm.z) / 2)) break;
  }
  return { camera: { x: cx, y: cy, z: cz }, target: { x: lm.x, y: lm.g + lm.top * 0.4, z: lm.z }, note: found(LAND_NAMES[dest], Math.hypot(lm.x - from.x, lm.z - from.z)) };
}
