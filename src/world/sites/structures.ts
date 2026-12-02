// Every block structure near an area: hilltop towers, farmhouses and windmills, biome landmarks, and town
// buildings. Each comes with its bounding box and a voxel function.
import { landmarksNear, landmarkVox } from './landmarks';
import { FARM_GRID, farmAt, farmhouseVox, windmillVox } from './farms';
import { towersNear, towerTop, towerVox } from './towers';
import { townsNear, townStructs } from '../towns/registry';
import type { Structure } from '../core/structure';

/** `inf` widens every footprint, for coarse samples that cover more than one block. */
export function structuresNear(x0: number, z0: number, x1: number, z1: number, inf: number): Structure[] {
  const out: Structure[] = [];
  for (const t of towersNear(x0, z0, x1, z1, inf))
    out.push({ bx0: t.x - t.hw - 2, bx1: t.x + t.hw + 2, bz0: t.z - t.hw - 2, bz1: t.z + t.hw + 2, by0: t.base, by1: towerTop(t), m: (x, y, z, i) => towerVox(t, x, y, z, i) });
  const FG = FARM_GRID;
  for (let gx = Math.floor((x0 - 70) / FG); gx <= Math.floor((x1 + 70) / FG); gx++)
    for (let gz = Math.floor((z0 - 70) / FG); gz <= Math.floor((z1 + 70) / FG); gz++) {
      const f = farmAt(gx, gz);
      if (!f) continue;
      const h = f.house;
      out.push({ bx0: h.x - h.hxw - 2, bx1: h.x + h.hxw + 2, bz0: h.z - h.hzw - 2, bz1: h.z + h.hzw + 2, by0: h.g - 5, by1: h.top, m: (x, y, z, i) => farmhouseVox(h, x, y, z, i) });
      if (f.mill) {
        const m = f.mill;
        out.push({ bx0: m.x - 5, bx1: m.x + 5, bz0: m.z - 5, bz1: m.z + 5, by0: m.g - 4, by1: m.g + 21, m: (x, y, z, i) => windmillVox(m, x, y, z, i) });
      }
    }
  for (const lm of landmarksNear(x0, z0, x1, z1)) out.push({ ...lm.box, m: (x, y, z) => landmarkVox(lm, x, y, z) });
  for (const t of townsNear(x0, z0, x1, z1)) townStructs(t, x0 - inf - 1, z0 - inf - 1, x1 + inf + 1, z1 + inf + 1, out);
  return out.filter(s => s.bx1 + inf >= x0 && s.bx0 - inf <= x1 && s.bz1 + inf >= z0 && s.bz0 - inf <= z1);
}
