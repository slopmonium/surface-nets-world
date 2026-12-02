// All props, smoke sources and glow sources of one column at one level. Smoke reaches further out (to level 4)
// than props (level 2), so chimneys and campfires can be spotted from afar.
import { S } from '../core/constants';
import { hash2 } from '../core/noise';
import { VOLCANO_GRID, volcanoAt } from '../terrain/features';
import { heightRaw } from '../terrain/landforms';
import { ground } from '../surface';
import { campAt, CAMP_GRID, type Camp } from '../sites/camps';
import { FARM_GRID, farmAt, type Farm } from '../sites/farms';
import { islandsNear } from '../sites/islands';
import { landmarksNear } from '../sites/landmarks';
import { ringAt, RING_GRID, type StoneRing } from '../sites/stoneRings';
import { towersNear, towerTop } from '../sites/towers';
import { townsNear } from '../towns/registry';
import type { ColumnProps } from '../protocol';
import { farmProps } from './farmProps';
import { Prop } from './kinds';
import { landmarkProps } from './landmarkProps';
import { HERALDRY } from './palettes';
import { plantGrid } from './plantGrid';
import { prop } from './records';
import { townProps } from './townProps';

export function columnProps(L: number, cx: number, cz: number): ColumnProps {
  const size = S << L, x0 = cx * size, z0 = cz * size, x1 = x0 + size, z1 = z0 + size;
  const inCol = (x: number, z: number) => x >= x0 && x < x1 && z >= z0 && z < z1;
  const farms: Farm[] = [], camps: Camp[] = [], rings: StoneRing[] = [];
  for (let gx = Math.floor(x0 / FARM_GRID); gx <= Math.floor((x1 - 1) / FARM_GRID); gx++)
    for (let gz = Math.floor(z0 / FARM_GRID); gz <= Math.floor((z1 - 1) / FARM_GRID); gz++) { const f = farmAt(gx, gz); if (f) farms.push(f); }
  for (let gx = Math.floor((x0 - 15) / CAMP_GRID); gx <= Math.floor((x1 + 15) / CAMP_GRID); gx++)
    for (let gz = Math.floor((z0 - 15) / CAMP_GRID); gz <= Math.floor((z1 + 15) / CAMP_GRID); gz++) { const c = campAt(gx, gz); if (c) camps.push(c); }
  for (let gx = Math.floor((x0 - 15) / RING_GRID); gx <= Math.floor((x1 + 15) / RING_GRID); gx++)
    for (let gz = Math.floor((z0 - 15) / RING_GRID); gz <= Math.floor((z1 + 15) / RING_GRID); gz++) { const r = ringAt(gx, gz); if (r) rings.push(r); }

  const smoke: number[] = [];
  for (const f of farms) if (inCol(f.house.chx, f.house.chz)) smoke.push(f.house.chx, f.house.top + 0.7, f.house.chz, 1);
  for (const c of camps) if (inCol(c.x, c.z)) smoke.push(c.x, c.y + 0.8, c.z, 1.4);
  for (let gx = Math.floor(x0 / VOLCANO_GRID); gx <= Math.floor((x1 - 1) / VOLCANO_GRID); gx++)            // volcano plumes, seen from far away
    for (let gz = Math.floor(z0 / VOLCANO_GRID); gz <= Math.floor((z1 - 1) / VOLCANO_GRID); gz++) {
      const v = volcanoAt(gx, gz);
      if (v && inCol(v.x, v.z)) smoke.push(v.x, heightRaw(v.x, v.z) + 6, v.z, 4.5);
    }
  const out: number[] = [], glow: number[] = [];
  const lms = landmarksNear(x0, z0, x1, z1);
  for (const lm of lms) landmarkProps(lm, out, glow, smoke, L, inCol);
  const towns = townsNear(x0, z0, x1, z1);
  for (const t of towns) for (let k = 0; k < t.smoke.length; k += 4) if (inCol(t.smoke[k], t.smoke[k + 2])) smoke.push(t.smoke[k], t.smoke[k + 1], t.smoke[k + 2], t.smoke[k + 3]);
  const smokeArr = smoke.length ? new Float32Array(smoke) : null;

  if (L <= 4) for (const f of farms) {
    const m = f.mill;
    if (m && inCol(m.x, m.z)) prop(out, Prop.WindmillSails, m.x + m.fx * 3.3, m.g + 13.5, m.z + m.fz * 3.3, 1, Math.atan2(-m.fx, m.fz), [0.92, 0.88, 0.78]);
  }
  if (L > 2) return { props: out.length ? new Float32Array(out) : null, smoke: smokeArr, glow: null };

  const towers = towersNear(x0, z0, x1, z1, 0);
  for (const t of towns) townProps(t, out, inCol);
  plantGrid(x0, z0, x1, z1, { islands: islandsNear(x0, z0, x1, z1), landmarks: lms, towers, camps, rings }, out, glow);
  for (const f of farms) farmProps(f, out, L, x0, z0, x1, z1, inCol);
  for (const t of towers) if (inCol(t.x, t.z)) {      // a banner on every tower
    const c = HERALDRY[Math.floor(hash2(t.x, t.z) * HERALDRY.length)], rot = hash2(t.z, t.x) * 6.28;
    if (t.roof) prop(out, Prop.Banner, t.x, towerTop(t) + 0.5, t.z, 1.1, rot, c);
    else { const px = t.x + t.hw, pz = t.z + t.hw; prop(out, Prop.Banner, px, t.top + 0.5 + (((px + pz) & 1) === 0 ? 1 : 0), pz, 1.1, rot, c); }
  }
  for (const c of camps) {
    if (inCol(c.x, c.z)) {
      prop(out, Prop.Campfire, c.x, c.y - 0.05, c.z, 1.6, 0, [0.52, 0.50, 0.48]);
      prop(out, Prop.Flames, c.x, c.y + 0.1, c.z, 1.9, 0, [1.0, 0.55, 0.16]);
    }
    for (const t of c.tents) if (inCol(t.x, t.z)) prop(out, Prop.Tent, t.x, ground(t.x, t.z) - 0.15, t.z, 1.7, t.rot, t.col);
  }
  for (const r of rings) for (let k = 0; k < r.n; k++) {
    const a = r.rot + k * 6.283 / r.n, x = r.x + Math.cos(a) * r.R, z = r.z + Math.sin(a) * r.R;
    if (!inCol(x, z)) continue;
    const v = 0.42 + 0.1 * hash2(k, Math.floor(r.x));
    prop(out, Prop.StandingStone, x, ground(x, z) - 0.4, z, 0.9 + 0.45 * hash2(Math.floor(r.z), k), -a, [v, v * 1.02, v * 1.06]);
  }
  return { props: out.length ? new Float32Array(out) : null, smoke: smokeArr, glow: glow.length ? new Float32Array(glow) : null };
}
