// Streets: every edge shared by two wards is a street. Some become alleys; the shortest routes from the gates
// to the market become main streets. Gates are picked on the wall, spread round it and clear of the castle.
import { hash2 } from '../core/noise';
import { EdgeLabel, type Point } from '../core/polygon';
import { riverDist, type TownRiver } from './river';
import type { WardPlan } from './plan';

/** Street half-widths. */
export const StreetHw = { Alley: 0.75, Street: 1.7, Main: 2.9, WallLane: 5 } as const;

export interface StreetNet {
  /** Half-width of the street between wards i and j. */
  between(i: number, j: number): number;
  /** Half-width along a ward edge with label l (a neighbour, the wall lane, or nothing for lot cuts). */
  edgeHw(i: number, l: number): number;
  gates: Point[];
}

interface Vert { k: string; x: number; z: number; adj: [Vert, number, number, number][] }

export function layStreets(plan: WardPlan, cx: number, cz: number, rnd: () => number, river: TownRiver | null): StreetNet {
  const { cells, hull, castle, plaza } = plan, N = cells.length, RW = river ? river.W : 0;
  const W = new Map<number, number>(), wkey = (i: number, j: number) => i < j ? i * 4096 + j : j * 4096 + i;
  for (let i = 0; i < N; i++) for (const v of cells[i]) if (v.l >= 0 && !W.has(wkey(i, v.l))) W.set(wkey(i, v.l), rnd() < 0.22 ? StreetHw.Alley : StreetHw.Street);
  // Graph of ward corners for routing.
  const V = new Map<string, Vert>(), vk = (p: Point) => Math.round(p.x * 8) + ',' + Math.round(p.z * 8);
  const vert = (p: Point) => { const k = vk(p); let v = V.get(k); if (!v) V.set(k, v = { k, x: p.x, z: p.z, adj: [] }); return v; };
  const onHull: Vert[] = [];
  for (let i = 0; i < N; i++) {
    const p = cells[i];
    for (let k = 0; k < p.length; k++) {
      const P = p[k], Q = p[(k + 1) % p.length], prev = p[(k + p.length - 1) % p.length];
      if (P.l >= 0) {
        const wet = river && riverDist(river, (P.x + Q.x) / 2, (P.z + Q.z) / 2) < RW + 2 ? 4 : 1;
        const a = vert(P), b = vert(Q), w = Math.hypot(P.x - Q.x, P.z - Q.z) * (0.85 + 0.3 * hash2(i, P.l)) * wet;
        a.adj.push([b, w, i, P.l]); b.adj.push([a, w, i, P.l]);
      }
      if ((prev.l === EdgeLabel.Wall) !== (P.l === EdgeLabel.Wall)) onHull.push(vert(P));
    }
  }
  // Gates: 3 or 4 hull points spread round the wall, away from the corner towers.
  const nG = 3 + (rnd() < 0.55 ? 1 : 0), a0 = rnd() * Math.PI * 2, gates: Vert[] = [];
  for (let gi = 0; gi < nG; gi++) {
    const ta = a0 + gi * Math.PI * 2 / nG + (rnd() - 0.5) * 0.5;
    let best: Vert | null = null, bs = Infinity;
    for (const v of onHull) {
      if (gates.includes(v) || (castle >= 0 && cells[castle].some(c => vk(c) === v.k)) || riverDist(river, v.x, v.z) < RW + 12) continue;
      let da = Math.abs(Math.atan2(v.z - cz, v.x - cx) - ta) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
      let dc = Infinity; for (const h of hull) dc = Math.min(dc, Math.hypot(h.x - v.x, h.z - v.z));
      const s = da + (dc < 9 ? 1 : 0);
      if (s < bs) { bs = s; best = v; }
    }
    if (best) gates.push(best);
  }
  const targets = new Set(cells[plaza].map(p => vk(p)));
  for (const gv of gates) {                                                // shortest route from each gate to the market
    const dist = new Map<string, number>([[gv.k, 0]]), prev = new Map<string, [string, number, number]>(), done = new Set<string>();
    let end: string | null = null;
    for (;;) {
      let u: string | null = null, du = Infinity;
      for (const [k, d] of dist) if (!done.has(k) && d < du) { du = d; u = k; }
      if (u === null) break;
      done.add(u);
      if (targets.has(u)) { end = u; break; }
      for (const [b, w, i, j] of V.get(u)!.adj) {
        const nd = du + w;
        if (nd < (dist.has(b.k) ? dist.get(b.k)! : Infinity)) { dist.set(b.k, nd); prev.set(b.k, [u, i, j]); }
      }
    }
    for (let k = end; k && prev.has(k); k = prev.get(k)![0]) { const [, i, j] = prev.get(k)!; W.set(wkey(i, j), StreetHw.Main); }
  }
  const between = (i: number, j: number) => W.get(wkey(i, j)) || StreetHw.Street;
  return {
    between,
    edgeHw: (i, l) => l === EdgeLabel.Wall ? StreetHw.WallLane : l === EdgeLabel.LotCut ? 0 : between(i, l),
    gates: gates.map(v => ({ x: v.x, z: v.z }))
  };
}
