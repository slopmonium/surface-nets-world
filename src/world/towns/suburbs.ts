// Suburbs: cottages and workshops along the roads outside the gates, each with a garden behind, and a few
// people and carts on the roads.
import { WATER } from '../core/constants';
import { pickWeighted } from '../core/noise';
import { polyArea, polyCentroid, polyDist, segmentDist, EdgeLabel, type PolyVertex } from '../core/polygon';
import { makeHouse, type WallStyle } from './buildings';
import { deco, decorateHouse, faceRot, walker, Decor, WOODS } from './streetLife';
import { riverDistT, type Town } from './town';

const SUB_ROOFS: ReadonlyArray<readonly [number, number]> = [[3, 6], [3, 16], [1.6, 3], [0.6, 11]];
const SUB_WALLS: ReadonlyArray<readonly [number, WallStyle]> = [[3, [7, 5, 7]], [2.5, [5, 5, 5]], [1, [19, 5, 2]], [0.8, [2, 2, 2]]];

/** Distance to the nearest country road of the town, ignoring one of them. */
export function roadDist(t: Pick<Town, 'roads'>, x: number, z: number, skip: number[] | null): number {
  let d = Infinity;
  for (const r of t.roads) {
    if (r === skip) continue;
    for (let k = 0; k + 3 < r.length; k += 2) d = Math.min(d, segmentDist(x, z, r[k], r[k + 1], r[k + 2], r[k + 3]));
  }
  return d;
}

/** `outGround` is the meshed ground outside the walls, where the houses must stand. */
export function buildSuburbs(t: Town, outGround: (x: number, z: number) => number, rnd: () => number): void {
  const RW = t.river ? t.river.W : 0;
  const lotBoxes: [number, number][] = [];
  for (const road of t.roads) {
    const dense = 0.82 + 0.18 * rnd(), reach = 12 + 2 * Math.floor(rnd() * 5);       // 6 to 10 stretches out from the gate
    for (let k = 0; k + 3 < road.length && k < reach; k += 2) {
      const ax = road[k], az = road[k + 1], dx = road[k + 2] - ax, dz = road[k + 3] - az, sl = Math.hypot(dx, dz), ux = dx / sl, uz = dz / sl;
      const pFill = dense * (1 - 0.7 * k / reach);
      for (let s = 0.5; s < sl - 4;) {
        const w = 6 + Math.floor(rnd() * 4);
        for (const side of [1, -1]) {
          if (rnd() > pFill) continue;
          const set = 3.2 + rnd() * 1.4, dep = 7 + Math.floor(rnd() * 4), nx = -uz * side, nz = ux * side;
          const at = (a: number, b: number): PolyVertex => ({ x: ax + ux * a + nx * b, z: az + uz * a + nz * b, l: EdgeLabel.LotCut });
          const lot = [at(s, set), at(s + w, set), at(s + w, set + dep), at(s, set + dep)];
          if (polyArea(lot) < 0) lot.reverse();
          for (let e = 0; e < 4; e++) {                                    // the edge facing the road is the front
            const A = lot[e], B = lot[(e + 1) % 4], mx = (A.x + B.x) / 2 - ax, mz = (A.z + B.z) / 2 - az;
            A.l = Math.abs(mx * nx + mz * nz - set) < 0.5 ? EdgeLabel.RoadFront : EdgeLabel.LotCut;
          }
          const c = polyCentroid(lot), pts = [...lot, c];
          let ok = true, lo = Infinity, hi = -Infinity;
          for (const q of pts) {
            if (polyDist(t.HE, q.x, q.z) > -8 || riverDistT(t, q.x, q.z) < RW + 6 || roadDist(t, q.x, q.z, road) < 3) { ok = false; break; }
            const y = outGround(q.x, q.z);
            lo = Math.min(lo, y); hi = Math.max(hi, y);
          }
          if (!ok || lo < WATER + 2 || hi - lo > 5) continue;
          if (lotBoxes.some(b => Math.hypot(b[0] - c.x, b[1] - c.z) < 7.5)) continue;     // clear of lots on other roads
          lotBoxes.push([c.x, c.z]);
          const floors = rnd() < 0.3 ? 2 : 1, roof = pickWeighted(rnd(), SUB_ROOFS), wall = pickWeighted(rnd(), SUB_WALLS);
          const b = makeHouse(lot, { x: ux, z: uz }, floors, roof, wall, rnd, Math.round(hi));
          t.structs.push(b);
          if (b.house.chx < 1e8 && rnd() < 0.45) t.smoke.push(b.house.chx, b.house.chTop + 0.8, b.house.chz, 0.75);
          decorateHouse(t.decor, b, rnd, 1.6);
          const g2 = at(s + w / 2 + (rnd() - 0.5) * 3, set + dep + 3 + rnd() * 2);              // a tree in the back garden
          if (rnd() < 0.6 && roadDist(t, g2.x, g2.z, null) > 3 && riverDistT(t, g2.x, g2.z) > RW + 3) t.trees.push(g2.x, g2.z, 0.75 + 0.4 * rnd(), rnd());
        }
        s += w + (rnd() < 0.2 ? 2 + rnd() * 5 : 0.4);
      }
      if (rnd() < 0.55) {                                                   // someone on the road
        const u = 3 + rnd() * (sl - 6), sg = rnd() < 0.5 ? 1 : -1;
        walker(t.decor, rnd, ax + ux * u, az + uz * u, ux * sg, uz * sg, Math.min(u, sl - u, 4 + rnd() * 4), outGround);
      }
      if (rnd() < 0.12) { const u = rnd() * sl, q = { x: ax + ux * u - uz * 2.6, z: az + uz * u + ux * 2.6 }; deco(t.decor, Decor.Cart, q.x, outGround(q.x, q.z), q.z, 1, 1, 1, faceRot(ux, uz), WOODS[0]); }
    }
  }
}
