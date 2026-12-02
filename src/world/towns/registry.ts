// Where towns are: at most one per 1200-block grid cell, on a river when one runs through the cell, otherwise on
// the flattest temperate ground. Towns are built lazily and cached, and the queries below answer for any point.
import { WATER } from '../core/constants';
import { hash2 } from '../core/noise';
import { polyDist, segmentDist, type Point } from '../core/polygon';
import { Biome, biomeNoiseAmp, biomeWeight } from '../terrain/biomes';
import { heightRaw } from '../terrain/landforms';
import { riverF, riverGrad, snapToRiver, traceRiver } from '../terrain/rivers';
import type { Structure } from '../core/structure';
import { buildTown, type RiverTrace } from './buildTown';
import { riverNearest } from './river';
import { riverDistT, townMaskT, type TempleInfo, type Town } from './town';
import type { BridgeShape } from './waterfront';

export const TOWN_GRID = 1200;
const TWG = TOWN_GRID;
const townCache = new Map<number, Town | null>();

/** The town of grid cell (gx, gz), or null. */
export function townAt(gx: number, gz: number): Town | null {
  const key = (gx + 1e6) * 2e6 + (gz + 1e6);
  if (townCache.has(key)) return townCache.get(key)!;
  townCache.set(key, null);                    // guards against re-entry while generating
  const t = siteTown(gx, gz);
  townCache.set(key, t);
  return t;
}

function siteTown(gx: number, gz: number): Town | null {
  if (hash2(gx * 13 + 7, gz * 29 + 3) >= 0.85) return null;
  const R = 80 + 42 * hash2(gx + 31, gz + 77);
  let best: { x: number; z: number; g: number; s?: number; river?: RiverTrace } | null = null;
  const near: [number, number][] = [];                                    // a river town, if a river runs through here
  if (hash2(gx * 7 + 3, gz * 5 + 11) < 0.75)
    for (let x = gx * TWG + 360; x <= (gx + 1) * TWG - 360; x += 36)
      for (let z = gz * TWG + 360; z <= (gz + 1) * TWG - 360; z += 36) if (Math.abs(riverF(x, z)) < 0.012 && biomeWeight(x, z, Biome.Temperate) > 0.97) near.push([x, z]);
  for (let c = 0; c < 12 && c < near.length && !best; c++) {
    const pick = near[Math.floor(hash2(gx + c * 37, gz + 9) * near.length)];
    const q = snapToRiver(pick[0], pick[1]);
    if (q.x < gx * TWG + 340 || q.x > (gx + 1) * TWG - 340 || q.z < gz * TWG + 340 || q.z > (gz + 1) * TWG - 340) continue;
    if (Math.abs(q.f) > 0.002 || biomeWeight(q.x, q.z, Biome.Temperate) < 0.97 || heightRaw(q.x, q.z) > WATER + 12) continue;
    const gr0 = riverGrad(q.x, q.z), gl0 = Math.hypot(gr0[1], gr0[2]) || 1e-9, Wn = 0.014 / gl0;   // the river's natural half-width
    if (Wn > 40) continue;                                               // too broad to wall in
    let lo = Infinity, hi = -Infinity, sum = 0, n = 0, wet = 0, ok = true;
    for (let k = 0; k < 30 && ok; k++) {
      const a = k * 2.39996, r = (R + 30) * Math.sqrt((k + 0.5) / 30), sx = q.x + Math.cos(a) * r, sz = q.z + Math.sin(a) * r;
      if (biomeWeight(sx, sz, Biome.Temperate) < 0.85) ok = false;
      if (Math.abs(riverF(sx, sz)) / gl0 < Wn + 10) continue;          // the river itself doesn't count
      const h = heightRaw(sx, sz);
      if (h < WATER + 1) { wet++; continue; }                           // a backwater or two is fine; the town is raised over them
      lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; n++;
    }
    if (!ok || n < 12 || wet > 9 || hi > WATER + 70 || hi - lo > 50) continue;
    const W = Math.max(8, Math.min(18, Wn * 0.6));                     // canalised a little inside the walls
    best = { x: q.x, z: q.z, g: Math.max(WATER + 7, Math.min(WATER + 16, sum / n)), river: { P: traceRiver(q.x, q.z, R + 320, 6), W } };
  }
  if (!best) for (let c = 0; c < 14; c++) {
    const x = gx * TWG + 400 + hash2(gx + c * 19, gz + 5) * (TWG - 800), z = gz * TWG + 400 + hash2(gx + 3, gz + c * 23) * (TWG - 800);
    if (biomeWeight(x, z, Biome.Temperate) < 0.97) continue;
    let lo = Infinity, hi = -Infinity, sum = 0, ok = true;
    for (let k = 0; k < 25 && ok; k++) {
      const a = k * 2.39996, r = (R + 30) * Math.sqrt((k + 0.5) / 25), sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
      if (biomeWeight(sx, sz, Biome.Temperate) < 0.85) ok = false;
      const h = heightRaw(sx, sz);
      lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h;
    }
    if (!ok || lo < WATER + 4 || hi > 175 || hi - lo > 46) continue;
    if (!best || hi - lo < best.s!) best = { x, z, s: hi - lo, g: sum / 25 };
  }
  if (!best) return null;
  return buildTown(Math.round(best.x), Math.round(best.z), R, Math.max(best.g, WATER + 6), Math.floor(hash2(gx + 101, gz + 707) * 4294967295), best.river,
                   (x, z) => biomeNoiseAmp(x, z) * (1 - townMaskAt(x, z)));
}

/** The town whose grid cell holds (x, z), if any. */
export const townFor = (x: number, z: number): Town | null => townAt(Math.floor(x / TWG), Math.floor(z / TWG));

/** Whether (x, z) is inside, or within m blocks outside, the walls of its cell's town. */
export const nearTown = (x: number, z: number, m: number): boolean => { const t = townFor(x, z); return !!t && polyDist(t.HE, x, z) > -m; };

/** How strongly a town levels the ground at (x, z), 0..1. */
export function townMaskAt(x: number, z: number): number {
  const t = townFor(x, z);
  return t && x > t.bx0 && x < t.bx1 && z > t.bz0 && z < t.bz1 ? townMaskT(t, x, z) : 0;
}

/** What the ground is in and around towns. */
export const TownGround = { None: 0, MainStreet: 1, Street: 2, Alley: 3, WallLane: 4, Paving: 5, Yard: 6, CountryRoad: 7, Quayside: 8 } as const;
export type TownGroundKind = typeof TownGround[keyof typeof TownGround];

export function townSurface(x: number, z: number): TownGroundKind {
  const t = townFor(x, z);
  if (!t || x < t.rx0 || x > t.rx1 || z < t.rz0 || z > t.rz1) return TownGround.None;
  const sd = polyDist(t.HE, x, z);
  if (t.river) {
    const d = riverDistT(t, x, z);
    if (d < t.river.W) return TownGround.None;
    if (d < t.river.W + 3 && sd > -1) return TownGround.Quayside;
  }
  if (sd < 0) {
    for (const r of t.roads) for (let k = 0; k + 3 < r.length; k += 2)
      if (segmentDist(x, z, r[k], r[k + 1], r[k + 2], r[k + 3]) < 2.1 - k * 0.012) return TownGround.CountryRoad;
    return TownGround.None;
  }
  let ci = 0, bd = Infinity;
  for (let i = 0; i < t.seeds.length; i++) { const s = t.seeds[i], d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) - t.wts[i]; if (d < bd) { bd = d; ci = i; } }
  const c = t.cells[ci], E = c.E;
  for (let o = 0, k = 0; o < E.length; o += 8, k++) {
    const e = (x - E[o]) * E[o + 2] + (z - E[o + 1]) * E[o + 3];
    if (e < c.hw[k]) {
      const w = c.hw[k], nb = E[o + 7];
      if (nb >= 0 && c.paved && t.cells[nb].paved && w < 2.5) continue;               // no lane between two squares
      return w >= 5 ? TownGround.WallLane : w > 2.5 ? TownGround.MainStreet : w > 1 ? TownGround.Street : TownGround.Alley;
    }
  }
  return c.role === 'market' || c.role === 'temple' || c.role === 'castle' ? TownGround.Paving : TownGround.Yard;
}

/** Towns whose roads or structures reach into an area. */
export function townsNear(x0: number, z0: number, x1: number, z1: number): Town[] {
  const out: Town[] = [];
  for (let gx = Math.floor((x0 - 400) / TWG); gx <= Math.floor((x1 + 400) / TWG); gx++)
    for (let gz = Math.floor((z0 - 400) / TWG); gz <= Math.floor((z1 + 400) / TWG); gz++) {
      const t = townAt(gx, gz);
      if (t && t.rx1 >= x0 && t.rx0 <= x1 && t.rz1 >= z0 && t.rz0 <= z1) out.push(t);
    }
  return out;
}

/** A town's structures in buckets overlapping an area, each once. */
export function townStructs(t: Town, x0: number, z0: number, x1: number, z1: number, out: Structure[]): void {
  const seen = new Set<Structure>();
  for (let bx = Math.floor(Math.max(x0, t.sx0) / 32); bx <= Math.floor(Math.min(x1, t.sx1) / 32); bx++)
    for (let bz = Math.floor(Math.max(z0, t.sz0) / 32); bz <= Math.floor(Math.min(z1, t.sz1) / 32); bz++) {
      const L = t.buckets.get(bx * 65536 + bz);
      if (L) for (const s of L) if (!seen.has(s)) { seen.add(s); out.push(s); }
    }
}

/** Inside (or right beside) a town house or bridge. */
export function townHouseAt(x: number, z: number): boolean {
  const t = townFor(x, z);
  if (!t || x < t.sx0 || x > t.sx1 || z < t.sz0 || z > t.sz1) return false;
  const L = t.buckets.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32));
  if (L) for (const s of L) if ((s.house || s.bridge) && x > s.bx0 - 1.5 && x < s.bx1 + 1.5 && z > s.bz0 - 1.5 && z < s.bz1 + 1.5) return true;
  return false;
}

/** What travel needs to know about a town. */
export interface TownSummary {
  x: number; z: number; g: number; R: number; gates: Point[]; market?: Point; temple?: TempleInfo;
  river: { W: number; x: number; z: number; tx: number; tz: number } | null;
  bridges: BridgeShape[];
}

/** The nearest town (optionally only river towns), searched in growing rings of cells. */
export function findTown(x: number, z: number, wantRiver: boolean): TownSummary | null {
  const cx = Math.floor(x / TWG), cz = Math.floor(z / TWG);
  for (let r = 0; r < 16; r++) {
    let best: Town | null = null, bd = Infinity;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const t = townAt(cx + i, cz + j);
      if (t && (!wantRiver || t.river)) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = t; } }
    }
    if (best) {
      const rv = best.river, n = rv ? riverNearest(rv, best.x, best.z) : null;
      return { x: best.x, z: best.z, g: best.g, R: best.R, gates: best.gates, market: best.market, temple: best.temple,
               river: rv && n ? { W: rv.W, x: n.x, z: n.z, tx: n.tx, tz: n.tz } : null, bridges: best.bridges || [] };
    }
  }
  return null;
}
