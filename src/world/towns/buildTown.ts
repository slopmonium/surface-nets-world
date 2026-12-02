// Builds one walled town from its seed, stage by stage. Every stage draws from the same random stream, in this
// order, so a town always comes out the same.
// Everything here is decided from the town's seed and heightRaw, never the final height(), which depends on towns.
import { vnoise3, rng32 } from '../core/noise';
import { makeRiver } from './river';
import { planWards } from './plan';
import { layStreets } from './streets';
import { buildWards } from './wards';
import { buildWalls } from './walls';
import { buildRiverworks } from './riverworks';
import { populateStreets } from './streetScenes';
import { buildSuburbs } from './suburbs';
import { townGround, townMaskT, type Town } from './town';

export interface RiverTrace { P: number[]; W: number }

/**
 * `noiseAmp` is the amplitude of the near-surface noise the world would have at a point without this town;
 * the town fades it out towards its walls, so suburbs can be placed on the ground the mesher will produce.
 */
export function buildTown(cx: number, cz: number, R: number, g: number, seed: number, river: RiverTrace | null | undefined,
                          noiseAmp: (x: number, z: number) => number): Town {
  const rnd = rng32(seed);
  const rv = river ? makeRiver(river.P, river.W) : null;
  const plan = planWards(cx, cz, R, seed, rnd, rv);
  const streets = layStreets(plan, cx, cz, rnd, rv);
  const t: Town = {
    x: cx, z: cz, R, g, river: rv, hull: plan.hull, HE: plan.HE, seeds: plan.seeds, wts: plan.wts, role: plan.role, cells: [], gates: streets.gates,
    roads: [], structs: [], trees: [], stalls: [], smoke: [], banners: [], boats: [], decor: [],
    bx0: 0, bx1: 0, bz0: 0, bz1: 0, rx0: 0, rx1: 0, rz0: 0, rz1: 0, sx0: 0, sx1: 0, sz0: 0, sz1: 0, buckets: new Map(), top: 0
  };
  buildWards(t, plan, streets, rnd);
  buildWalls(t, rnd);
  // The ground the meshed surface will have outside the walls (no flattening out there, full surface noise).
  const outGround = (x: number, z: number) => {
    const h = townGround(t, x, z), amp = noiseAmp(x, z) * (1 - townMaskT(t, x, z));
    let y = h;
    for (let it = 0; it < 4; it++) y = h - amp * (vnoise3(x / 22, y / 15, z / 22) - 0.5);
    return y;
  };
  buildRiverworks(t, plan.cells, streets, outGround, rnd);
  populateStreets(t, plan.cells, streets, rnd);
  buildSuburbs(t, outGround, rnd);
  indexTown(t);
  return t;
}

/** Bounds and a 32-block bucket grid of structures for fast lookups. */
function indexTown(t: Town): void {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const h of t.hull) { x0 = Math.min(x0, h.x); x1 = Math.max(x1, h.x); z0 = Math.min(z0, h.z); z1 = Math.max(z1, h.z); }
  t.bx0 = x0 - 40; t.bx1 = x1 + 40; t.bz0 = z0 - 40; t.bz1 = z1 + 40;
  t.rx0 = t.bx0; t.rx1 = t.bx1; t.rz0 = t.bz0; t.rz1 = t.bz1;
  for (const r of t.roads) for (let k = 0; k < r.length; k += 2) { t.rx0 = Math.min(t.rx0, r[k] - 4); t.rx1 = Math.max(t.rx1, r[k] + 4); t.rz0 = Math.min(t.rz0, r[k + 1] - 4); t.rz1 = Math.max(t.rz1, r[k + 1] + 4); }
  t.sx0 = t.bx0; t.sx1 = t.bx1; t.sz0 = t.bz0; t.sz1 = t.bz1;
  for (const s of t.structs) { t.sx0 = Math.min(t.sx0, s.bx0); t.sx1 = Math.max(t.sx1, s.bx1); t.sz0 = Math.min(t.sz0, s.bz0); t.sz1 = Math.max(t.sz1, s.bz1); }
  t.rx0 = Math.min(t.rx0, t.sx0); t.rx1 = Math.max(t.rx1, t.sx1); t.rz0 = Math.min(t.rz0, t.sz0); t.rz1 = Math.max(t.rz1, t.sz1);
  for (const s of t.structs)
    for (let bx = Math.floor(s.bx0 / 32); bx <= Math.floor(s.bx1 / 32); bx++)
      for (let bz = Math.floor(s.bz0 / 32); bz <= Math.floor(s.bz1 / 32); bz++) {
        const k = bx * 65536 + bz;
        let L = t.buckets.get(k);
        if (!L) t.buckets.set(k, L = []);
        L.push(s);
      }
  t.top = 0;
  for (const s of t.structs) t.top = Math.max(t.top, s.by1);
}
