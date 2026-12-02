// A river town's traced river: its centreline as a polyline, its canalised half-width, and a 16-block bucket
// grid of segments so distance queries only look at nearby ones.
import { polyCentroid, type Point } from '../core/polygon';

export interface TownRiver {
  /** Centreline as flat x, z pairs. */
  P: Float64Array;
  /** Half-width of the channel inside the walls. */
  W: number;
  buckets: Map<number, number[]>;
}

export interface RiverPoint { d: number; x: number; z: number; tx: number; tz: number }

export function makeRiver(P: ArrayLike<number>, W: number): TownRiver {
  const rv: TownRiver = { P: new Float64Array(P), W, buckets: new Map() };
  for (let i = 0; i + 3 < P.length; i += 2) {
    const m = W + 10;
    for (let bx = Math.floor((Math.min(P[i], P[i + 2]) - m) / 16); bx <= Math.floor((Math.max(P[i], P[i + 2]) + m) / 16); bx++)
      for (let bz = Math.floor((Math.min(P[i + 1], P[i + 3]) - m) / 16); bz <= Math.floor((Math.max(P[i + 1], P[i + 3]) + m) / 16); bz++) {
        const k = bx * 65536 + bz;
        let L = rv.buckets.get(k);
        if (!L) rv.buckets.set(k, L = []);
        L.push(i);
      }
  }
  return rv;
}

/** Distance to the centreline, Infinity when far from it (or when there is no river). */
export function riverDist(rv: TownRiver | null, x: number, z: number): number {
  if (!rv) return Infinity;
  const L = rv.buckets.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16));
  if (!L) return Infinity;
  const P = rv.P;
  let d2 = Infinity;
  for (const i of L) {
    const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz || 1e-9;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), ex = x - ax - dx * u, ez = z - az - dz * u;
    d2 = Math.min(d2, ex * ex + ez * ez);
  }
  return Math.sqrt(d2);
}

/** The nearest point on the whole centreline, with the river's unit direction there. */
export function riverNearest(rv: TownRiver, x: number, z: number): RiverPoint {
  const P = rv.P;
  let best: RiverPoint = { d: Infinity, x: 0, z: 0, tx: 0, tz: 0 };
  for (let i = 0; i + 3 < P.length; i += 2) {
    const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l = Math.hypot(dx, dz) || 1e-9;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), px = ax + dx * u, pz = az + dz * u, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, x: px, z: pz, tx: dx / l, tz: dz / l };
  }
  return best;
}

/** Whether a convex polygon comes within m of the channel's banks, or straddles the river. */
export function polyNearRiver(rv: TownRiver | null, p: ReadonlyArray<Point>, m: number): boolean {
  if (!rv || !p.length) return false;
  const c = polyCentroid(p), pts: Point[] = [c];
  for (let k = 0; k < p.length; k++) { const P = p[k], Q = p[(k + 1) % p.length]; pts.push(P, { x: (P.x + Q.x) / 2, z: (P.z + Q.z) / 2 }); }
  if (pts.some(q => riverDist(rv, q.x, q.z) < rv.W + m)) return true;
  const nr = riverNearest(rv, c.x, c.z), nx = -nr.tz, nz = nr.tx;     // or straddling it
  let pos = false, neg = false;
  for (const q of p) { const sd = (q.x - nr.x) * nx + (q.z - nr.z) * nz; if (sd > 0) pos = true; else neg = true; }
  return pos && neg && nr.d < 60;
}
