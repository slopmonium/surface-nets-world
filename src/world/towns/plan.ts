// Town plan: a convex wall round the centre, wards as Voronoi cells of relaxed seeds inside it, and a role
// for each ward. The market, cathedral close and castle then get weight, so their cells grow at their
// neighbours' expense.
import { convexHull, edgesOf, polyArea, polyCentroid, polyDist, voronoi, EdgeLabel, type EdgeTable, type Point, type Polygon } from '../core/polygon';
import { polyNearRiver, type TownRiver } from './river';
import type { WardRole } from './town';

export interface WardPlan {
  hull: Polygon;
  HE: EdgeTable;
  seeds: Point[];
  /** Ward cells after weighting; edges are labelled with the neighbouring ward or the wall. */
  cells: Polygon[];
  role: WardRole[];
  wts: number[];
  /** Index of the market ward. */
  plaza: number;
  /** Index of the castle ward, or -1. */
  castle: number;
}

export function planWards(cx: number, cz: number, R: number, seed: number, rnd: () => number, river: TownRiver | null): WardPlan {
  // Wall: a convex hull of jittered points round the centre.
  const nw = 11 + Math.floor(rnd() * 6), pts: Point[] = [];
  for (let i = 0; i < nw; i++) {
    const a = (i + (rnd() - 0.5) * 0.5) / nw * Math.PI * 2, r = R * (0.84 + 0.26 * rnd());
    pts.push({ x: cx + Math.cos(a) * r * (1 + 0.12 * Math.cos(2 * a + seed)), z: cz + Math.sin(a) * r });
  }
  const hull: Polygon = convexHull(pts).map(p => ({ x: p.x, z: p.z, l: EdgeLabel.Wall }));
  const HE = edgesOf(hull);
  // Ward seeds on a sunflower spiral, then relaxed twice so the wards even out.
  const nW = Math.round(Math.PI * R * R / 700);
  let seeds: Point[] = [];
  for (let k = 0; k < nW; k++) {
    const r = R * 0.95 * Math.sqrt((k + 0.5) / nW), a = k * 2.39996 + rnd() * 0.7;
    const s = { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r };
    if (polyDist(HE, s.x, s.z) > 3) seeds.push(s);
  }
  let cells = voronoi(seeds, hull);
  for (let it = 0; it < 2; it++) {
    seeds = cells.map((p, i) => p.length ? polyCentroid(p) : seeds[i]);
    cells = voronoi(seeds, hull);
  }
  const N = seeds.length;
  // Ward roles, chosen on the relaxed layout.
  const area = cells.map(p => p.length ? polyArea(p) : 0);
  const nbrs = (i: number) => [...new Set(cells[i].filter(v => v.l >= 0).map(v => v.l))];
  const role: WardRole[] = new Array<WardRole>(N).fill('res');
  let plaza = 0;
  { let bd = Infinity; const ox = cx + (rnd() - 0.5) * R * 0.3, oz = cz + (rnd() - 0.5) * R * 0.3;
    for (let i = 0; i < N; i++) { const d = Math.hypot(seeds[i].x - ox, seeds[i].z - oz); if (d < bd && cells[i].length && !polyNearRiver(river, cells[i], 14)) { bd = d; plaza = i; } } }
  role[plaza] = 'market';
  let temple = -1, castle = -1;
  for (const j of nbrs(plaza)) if (!polyNearRiver(river, cells[j], 16) && (temple < 0 || area[j] > area[temple])) temple = j;
  if (temple >= 0) role[temple] = 'temple';
  if (R > 85) {
    const near = new Set([plaza, temple, ...nbrs(plaza), ...(temple >= 0 ? nbrs(temple) : [])]);
    for (let i = 0; i < N; i++) {
      if (near.has(i) || !cells[i].some(v => v.l === EdgeLabel.Wall) || polyNearRiver(river, cells[i], 14)) continue;
      if (castle < 0 || area[i] > area[castle]) castle = i;
    }
    if (castle >= 0) role[castle] = 'castle';
  }
  for (let tries = 0, parks = 0; tries < 30 && parks < (N > 30 ? 2 : 1); tries++) {
    const i = Math.floor(rnd() * N);
    if (role[i] === 'res' && area[i] > 300 && !nbrs(i).some(j => role[j] !== 'res')) { role[i] = 'park'; parks++; }
  }
  const wts = seeds.map((_, i) => role[i] === 'market' ? 420 : role[i] === 'temple' ? 700 : role[i] === 'castle' ? 560 : 0);
  cells = voronoi(seeds, hull, wts);
  return { hull, HE, seeds, cells, role, wts, plaza, castle };
}
